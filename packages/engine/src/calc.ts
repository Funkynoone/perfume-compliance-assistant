import type { ExposureProfile, FormulaLine, IfraKind, IfraStandard, MaterialLibrary } from './types';

export interface FormulaTotals {
  concentrateTotal: number;
  pureTotal: number;
  /** share of finished product per line, keyed by line name */
  perLine: { name: string; pureG: number; levelInProduct: number }[];
}

/** concentrateShare: fraction of finished product that is the concentrate.
 *  mode 'as-weighed' (default): whole concentrate counts as the share.
 *  mode 'pure-only': only pure material counts as the share (sensitivity). */
export function computeFormula(
  lines: FormulaLine[],
  concentrateShare: number,
  mode: 'as-weighed' | 'pure-only' = 'as-weighed',
): FormulaTotals {
  const concentrateTotal = lines.reduce((a, l) => a + l.weight, 0);
  const pureTotal = lines.reduce((a, l) => a + l.dilution * l.weight, 0);
  const denom = mode === 'as-weighed' ? concentrateTotal : pureTotal;
  return {
    concentrateTotal,
    pureTotal,
    perLine: lines.map((l) => {
      const pureG = l.dilution * l.weight;
      return { name: l.name, pureG, levelInProduct: (pureG / denom) * concentrateShare };
    }),
  };
}

export interface RollupResult {
  byCas: Map<string, { level: number; contributors: { material: string; level: number }[] }>;
  unidentified: string[]; // no CAS and no constituents
  assumedPure: string[];
  incomplete: string[]; // natural/mixture with constituents summing < 1
  /** identified lines whose identity is not verified from a supplier document (a warning on every result that uses them) */
  unverified: string[];
}

export function rollup(totals: FormulaTotals, lib: MaterialLibrary): RollupResult {
  const byCas: RollupResult['byCas'] = new Map();
  const unidentified: string[] = [];
  const assumedPure: string[] = [];
  const incomplete: string[] = [];
  const unverified: string[] = [];
  const add = (cas: string, material: string, level: number) => {
    const e = byCas.get(cas) ?? { level: 0, contributors: [] };
    e.level += level;
    e.contributors.push({ material, level });
    byCas.set(cas, e);
  };
  for (const l of totals.perLine) {
    const m = lib[l.name];
    if ((m?.constituents?.length || m?.cas) && m.casVerified !== true) unverified.push(l.name);
    if (m?.constituents?.length) {
      let sum = 0;
      for (const c of m.constituents) {
        add(c.cas, l.name, l.levelInProduct * c.fraction);
        sum += c.fraction;
      }
      if (sum < 1 - 1e-9) incomplete.push(l.name);
    } else if (m?.cas) {
      add(m.cas, l.name, l.levelInProduct);
      for (const x of m.alsoContributes ?? []) add(x.cas, l.name, l.levelInProduct * x.fraction);
      assumedPure.push(l.name);
    } else unidentified.push(l.name);
  }
  return { byCas, unidentified, assumedPure, incomplete, unverified };
}

export type IfraStatus = 'pass' | 'fail' | 'present-prohibited' | 'absent' | 'checklist-only' | 'needs-review' | 'justified';
export interface IfraRow {
  id: string;
  title: string;
  kinds: IfraKind[];
  level: number;
  limit?: number;
  utilisation?: number;
  status: IfraStatus;
  /** true when the standard also has a specification: supplier certificate must confirm it */
  specificationChecklist: boolean;
  /** the assessor's justification for a trace or impurity of a prohibited substance */
  justification?: string;
}

/** justifications are keyed `ifra:<standard id>`; they only apply to prohibited substances (traces and impurities, IFRA Guidance 1.4, p.13). */
export function ifraCheck(r: RollupResult, standards: IfraStandard[], justifications: Record<string, string> = {}): IfraRow[] {
  return standards.map((s) => {
    const level = s.cas.reduce((a, c) => a + (r.byCas.get(c)?.level ?? 0), 0);
    const specificationChecklist = s.kinds.includes('Specification');
    const base = { id: s.id, title: s.title, kinds: s.kinds, level, specificationChecklist };
    const hasLimit = s.cat4Limit !== undefined;
    if (s.review && !hasLimit) return { ...base, status: level === 0 ? ('absent' as const) : ('needs-review' as const) };
    if (!hasLimit && !s.kinds.includes('Prohibition')) {
      // pure specification, or restriction without a Category 4 figure
      if (s.kinds.includes('Restriction')) throw new Error(`${s.id}: restriction without Category 4 limit`);
      return { ...base, status: 'checklist-only' as const };
    }
    if (level === 0) return { ...base, limit: s.cat4Limit, status: 'absent' as const };
    if (!hasLimit) {
      const j = justifications[`ifra:${s.id}`];
      return j ? { ...base, status: 'justified' as const, justification: j } : { ...base, status: 'present-prohibited' as const };
    }
    return { ...base, limit: s.cat4Limit, utilisation: level / s.cat4Limit!, status: level > s.cat4Limit! ? ('fail' as const) : ('pass' as const) };
  });
}

export function allergenDeclaration(r: RollupResult, allergenCas: string[], threshold = 0.00001) {
  return allergenCas
    .map((cas) => ({ cas, level: r.byCas.get(cas)?.level ?? 0 }))
    .filter((a) => a.level > threshold);
}

export function marginOfSafety(level: number, podMgPerKgDay: number, p: ExposureProfile) {
  const sed = (level * p.dailyAmountG * 1000 * p.retention * p.absorption) / p.bodyWeightKg;
  return { sed, mos: podMgPerKgDay / sed, podNeeded: sed * p.targetMos };
}

export interface AllergenEntry {
  entry: number;
  inci: string; // declared name
  cas: string[];
  group: boolean;
}
export interface AllergenRow {
  entry: number;
  inci: string;
  level: number;
  declare: boolean;
  contributors: { material: string; cas: string; level: number }[];
}

/** Declare by Annex III entry: group entries sum all their CAS (declared once under the group name). */
export function allergenByEntry(r: RollupResult, entries: AllergenEntry[], threshold = 0.00001): AllergenRow[] {
  const rows: AllergenRow[] = [];
  for (const e of entries) {
    const contributors = e.cas.flatMap((cas) => (r.byCas.get(cas)?.contributors ?? []).map((c) => ({ ...c, cas })));
    const level = contributors.reduce((a, c) => a + c.level, 0);
    if (level > 0) rows.push({ entry: e.entry, inci: e.inci, level, declare: level > threshold, contributors });
  }
  return rows.sort((a, b) => a.inci.localeCompare(b.inci));
}
