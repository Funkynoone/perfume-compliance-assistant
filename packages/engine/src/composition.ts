import { checkConstituents, isIsoDate, type MaterialRecord } from './library';
import { isValidCas, matchName, type Dictionary } from './match';
import { parsePercentRange } from './supplier';
import type { Constituent } from './types';

/** Share of a natural, mixture or base that the listed constituents must account for before the composition can be accepted. The assessor may change it. */
export const DEFAULT_COVERAGE_THRESHOLD = 0.9;

// ---------------------------------------------------------------- import of a certificate table

const CAS_IN_TEXT = /\b\d{2,7}-\d{2}-\d\b/;
const EC_IN_TEXT = /\b\d{3}-\d{3}-\d\b/;

/** One row of a pasted certificate table. Percentages as printed, not yet fractions. */
export interface ImportRow {
  raw: string;
  name?: string;
  cas?: string;
  min?: number;
  typical?: number;
  max?: number;
  errors: string[];
}

/**
 * Range rule (to be confirmed by the assessor, docs/rules.md section 14):
 * one value is the typical value and also the minimum and maximum; "a - b" gives min a, max b and typical (a + b) / 2;
 * "< b" gives min 0, max b and typical b / 2; three columns are read as minimum, typical, maximum.
 */
export function readAmounts(cells: string[]): { min?: number; typical?: number; max?: number; error?: string } {
  const nums = cells.filter((c) => /\d/.test(c));
  if (!nums.length) return { error: 'no percentage found' };
  if (nums.length >= 2 && nums.length <= 3) {
    const v = nums.map((c) => parsePercentRange(c)?.min ?? parsePercentRange(c)?.max);
    if (v.some((x) => x === undefined || Number.isNaN(x))) return { error: 'percentage not readable' };
    const [a, b, c] = v as number[];
    if (nums.length === 2) return a <= b ? { min: a, max: b, typical: (a + b) / 2 } : { error: 'minimum above maximum' };
    return a <= b && b <= c ? { min: a, typical: b, max: c } : { error: 'minimum, typical and maximum are not in ascending order' };
  }
  if (nums.length > 3) return { error: 'too many numeric columns' };
  const r = parsePercentRange(nums[0]);
  if (!r) return { error: 'percentage not readable' };
  if (r.min !== undefined && r.max !== undefined) return r.min === r.max ? { min: r.min, typical: r.min, max: r.max } : { min: r.min, max: r.max, typical: (r.min + r.max) / 2 };
  if (r.max !== undefined) return { min: 0, max: r.max, typical: r.max / 2 };
  return { error: 'percentage not readable' };
}

/** Rows of a composition table: name, CAS, percentage or range, in any column order. Header rows (no digit) are skipped. Nothing is guessed. */
export function parseCompositionImport(text: string): ImportRow[] {
  const rows: ImportRow[] = [];
  for (const raw of text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean)) {
    if (!/\d/.test(raw)) continue; // header or note
    const delim = raw.includes('\t') ? '\t' : raw.includes(';') ? ';' : ',';
    const cells = raw.split(delim).map((c) => c.trim()).filter((c) => c !== '');
    const errors: string[] = [];
    const cas = cells.map((c) => c.match(CAS_IN_TEXT)?.[0]).find(Boolean);
    const rest = cells
      .map((c) => c.replace(CAS_IN_TEXT, '').replace(EC_IN_TEXT, '').replace(/[()[\]]/g, ' ').trim())
      .filter((c) => c !== '');
    let nameCell = rest.find((c) => !/^[\d\s.,%<>≥≤=–-]+$/.test(c) && !/^(cas|ec)\b/i.test(c));
    const amountCells = rest.filter((c) => c !== nameCell && /\d/.test(c));
    // "Limonene (138-86-3) 8": the percentage trails the name in the same cell
    const trail = nameCell?.match(/^(.*?\S)\s+([<≥≤>=]?\s*\d+(?:[.,]\d+)?(?:\s*[-–]\s*[<≤]?\s*\d+(?:[.,]\d+)?)?\s*%?)$/);
    if (trail && !amountCells.length) { nameCell = trail[1].trim(); amountCells.push(trail[2]); }
    const amounts = readAmounts(amountCells);
    if (amounts.error) errors.push(amounts.error);
    if (cas && !isValidCas(cas)) errors.push(`${cas} is not a valid CAS number (check digit)`);
    if (!cas && !nameCell) errors.push('no name and no CAS');
    if ((amounts.max ?? 0) > 100) errors.push('above 100 %');
    rows.push({ raw, ...(nameCell ? { name: nameCell } : {}), ...(cas ? { cas } : {}), ...amounts, errors });
  }
  return rows;
}

export interface CasCandidate { cas: string; canonical: string; confidence: number }
export interface ResolvedRow extends ImportRow {
  /** 'cas': the table gave a valid CAS. 'matched': one automatic candidate, needs confirmation. 'pick': several candidates. 'unmatched': nothing found, the CAS must be typed. */
  state: 'cas' | 'matched' | 'pick' | 'unmatched' | 'invalid';
  candidates: CasCandidate[];
}

/** Map each name-only row to candidate CAS numbers from the dictionary. A match is never applied without the owner's confirmation. */
export function resolveImportRows(rows: ImportRow[], dict: Dictionary): ResolvedRow[] {
  return rows.map((r) => {
    if (r.errors.length) return { ...r, state: 'invalid' as const, candidates: [] };
    if (r.cas) return { ...r, state: 'cas' as const, candidates: [] };
    const m = matchName(r.name ?? '', dict);
    const candidates = m.candidates.filter((c) => c.entry.cas).map((c) => ({ cas: c.entry.cas!, canonical: c.entry.canonical, confidence: c.confidence }));
    if (!candidates.length) return { ...r, state: 'unmatched' as const, candidates };
    return { ...r, state: m.decision === 'auto' && candidates.length >= 1 ? ('matched' as const) : ('pick' as const), candidates };
  });
}

/** Resolved rows (each with a chosen valid CAS) as constituents with min, typical and max. Source 'supplier': the numbers come from the certificate. */
export function importToConstituents(rows: { cas: string; name?: string; min?: number; typical?: number; max?: number }[]): Constituent[] {
  return rows.map((r) => {
    const typical = r.typical ?? r.max ?? r.min ?? 0;
    return {
      cas: r.cas, name: r.name, fraction: typical / 100, source: 'supplier' as const,
      ...(r.min !== undefined ? { min: r.min / 100 } : {}), ...(r.max !== undefined ? { max: r.max / 100 } : {}),
    };
  });
}

// ---------------------------------------------------------------- coverage and acceptance

/** Stable text for a constituent table; an acceptance holds only while this is unchanged. */
export function constituentsKey(list: Constituent[]): string {
  return [...list].sort((a, b) => a.cas.localeCompare(b.cas)).map((c) => `${c.cas}:${c.fraction}:${c.min ?? ''}:${c.max ?? ''}:${c.source}`).join('|');
}

export interface Coverage { typical: number; max: number; listed: number }

/** Share of the material's weight accounted for by the listed constituents, at typical and at maximum values. */
export function compositionCoverage(m: MaterialRecord): Coverage {
  const { merged } = checkConstituents(m.constituents);
  return { typical: merged.reduce((a, c) => a + c.fraction, 0), max: merged.reduce((a, c) => a + (c.max ?? c.fraction), 0), listed: merged.length };
}

export type CompositionState = 'none' | 'incomplete' | 'unaccepted' | 'accepted';
export interface CompositionStatus {
  id: string;
  name: string;
  type: MaterialRecord['type'];
  state: CompositionState;
  coverage: Coverage;
  /** below the threshold: flagged incomplete whatever else is true */
  belowThreshold: boolean;
  /** why the composition cannot be accepted yet */
  reasons: string[];
}

export function compositionStatus(m: MaterialRecord, threshold = DEFAULT_COVERAGE_THRESHOLD): CompositionStatus {
  const coverage = compositionCoverage(m);
  const base = { id: m.id, name: m.name, type: m.type, coverage };
  if (!m.constituents.length) return { ...base, state: 'none', belowThreshold: true, reasons: ['no constituents entered'] };
  const reasons: string[] = [];
  const check = checkConstituents(m.constituents);
  for (const i of check.issues.filter((x) => x.level === 'error')) reasons.push(i.message);
  const belowThreshold = coverage.typical < threshold - 1e-9;
  if (belowThreshold) reasons.push(`listed constituents account for ${(coverage.typical * 100).toFixed(1)} % of the weight, below the ${(threshold * 100).toFixed(0)} % threshold`);
  if (m.constituents.some((c) => c.source === 'ifra-annex-typical')) reasons.push('IFRA typical levels cover only IFRA-restricted constituents; they are not a composition');
  const accepted = m.compositionAccepted && m.compositionAccepted.key === constituentsKey(m.constituents);
  if (belowThreshold) return { ...base, state: 'incomplete', belowThreshold, reasons };
  if (reasons.length) return { ...base, state: 'unaccepted', belowThreshold, reasons };
  if (!accepted) return { ...base, state: 'unaccepted', belowThreshold, reasons: m.compositionAccepted ? ['the table changed after it was accepted'] : ['not yet accepted'] };
  return { ...base, state: 'accepted', belowThreshold, reasons: [] };
}

/** The owner accepts the table as the basis of the checks. Refused when the table is incomplete or not a composition. */
export function acceptComposition(m: MaterialRecord, today: string, by: string | undefined, threshold = DEFAULT_COVERAGE_THRESHOLD): { material: MaterialRecord; errors: string[] } {
  if (!isIsoDate(today)) return { material: m, errors: ['invalid date'] };
  const st = compositionStatus({ ...m, compositionAccepted: { date: today, key: constituentsKey(m.constituents) } }, threshold);
  if (st.state !== 'accepted') return { material: m, errors: st.reasons };
  return { material: { ...m, compositionAccepted: { date: today, ...(by ? { by } : {}), key: constituentsKey(m.constituents) } }, errors: [] };
}

/** Only natural, mixture and base materials need a composition. */
export const needsComposition = (m: MaterialRecord): boolean => m.type !== 'single';
