import { normaliseForMatch } from './match';
import type { FormulaLine, MaterialLibrary } from './types';

/** A limit the formula is held to, as a fraction of the finished product. */
export interface LimitTarget {
  id: string;
  label: string;
  /** every CAS counted against the limit (group standards and group entries list several) */
  cas: string[];
  limit: number;
  source: string;
}

export interface WhatIfRow {
  lineIndex: number;
  lineName: string;
  weight: number;
  dilution: number;
  /** the strictest limit that binds this line */
  target: LimitTarget;
  levelBefore: number;
  utilisation: number;
  /** largest weight in g of this line that keeps the substance within the limit, all other lines unchanged */
  maxWeight: number | null;
  status: 'reduce' | 'headroom' | 'infeasible';
  /** percent of the current weight to remove (positive) or add (negative) */
  changePct?: number;
  arithmetic: string[];
  /** the other limits that apply to the same line, with the weight each would allow */
  otherTargets: { label: string; maxWeight: number | null }[];
}

export interface WhatIfInput {
  lines: FormulaLine[];
  lib: MaterialLibrary;
  share: number;
  mode: 'as-weighed' | 'pure-only';
  targets: LimitTarget[];
  /** report substances above this fraction of their limit (default 0.8) */
  threshold?: number;
}

const g = (x: number) => (Math.abs(x) >= 1 ? x.toFixed(3) : x.toPrecision(4));
const pc = (x: number) => `${+(x * 100).toPrecision(5)} %`;

/** Fraction of each line's pure content that is a given CAS (1 for an identified single material, constituent fractions for naturals). */
function fractionsOf(lib: MaterialLibrary, name: string): Map<string, number> {
  const m = lib[name];
  const out = new Map<string, number>();
  if (m?.constituents?.length) for (const c of m.constituents) out.set(c.cas, (out.get(c.cas) ?? 0) + c.fraction);
  else if (m?.cas) out.set(m.cas, 1);
  return out;
}

interface Solved { x: number | null; feasible: boolean; A: number; B: number; D0: number; O: number; k: number; fi: number; denom: number }

function solve(i: number, w: Input, target: LimitTarget, fi: number, totalGrams: number): Solved {
  const l = w.lines[i];
  const d = l.dilution;
  const T = w.lines.reduce((a, x) => a + x.weight, 0);
  const Pu = w.lines.reduce((a, x) => a + x.dilution * x.weight, 0);
  const denom = w.mode === 'as-weighed' ? T : Pu;
  const k = w.mode === 'as-weighed' ? 1 : d;
  const D0 = denom - k * l.weight;
  const O = totalGrams - d * fi * l.weight;
  const A = w.share * d * fi - target.limit * k;
  const B = target.limit * D0 - w.share * O;
  let x: number | null;
  let feasible = true;
  if (A > 1e-15) { if (B < 0) { feasible = false; x = null; } else x = B / A; }
  else if (B >= 0) x = null; // adding more of this line never breaks the limit
  else { feasible = false; x = null; }
  return { x, feasible, A, B, D0, O, k, fi, denom };
}
type Input = WhatIfInput;

export function whatIfReductions(input: WhatIfInput): WhatIfRow[] {
  const threshold = input.threshold ?? 0.8;
  const { lines, lib, share, mode, targets } = input;
  const Tot = lines.reduce((a, x) => a + x.weight, 0);
  const Pu = lines.reduce((a, x) => a + x.dilution * x.weight, 0);
  const denom = mode === 'as-weighed' ? Tot : Pu;
  const fr = lines.map((l) => fractionsOf(lib, l.name));
  type Cand = { i: number; target: LimitTarget; level: number; s: Solved };
  const perLine = new Map<number, Cand[]>();
  const flaggedLines = new Set<number>();
  for (const t of targets) {
    const fi = lines.map((_, i) => t.cas.reduce((a, c) => a + (fr[i].get(c) ?? 0), 0));
    const grams = lines.map((l, i) => l.dilution * l.weight * fi[i]);
    const totalGrams = grams.reduce((a, x) => a + x, 0);
    if (totalGrams <= 0) continue;
    const level = (share * totalGrams) / denom;
    for (let i = 0; i < lines.length; i++) {
      if (grams[i] <= 0) continue;
      const s = solve(i, input, t, fi[i], totalGrams);
      const list = perLine.get(i) ?? [];
      list.push({ i, target: t, level, s });
      perLine.set(i, list);
      if (level / t.limit > threshold) flaggedLines.add(i);
    }
  }
  const rows: WhatIfRow[] = [];
  for (const i of [...flaggedLines].sort((a, b) => a - b)) {
    const cands = perLine.get(i)!;
    // the binding limit is the one that allows the smallest weight; infeasible limits come first
    const rank = (c: Cand) => (c.s.feasible ? (c.s.x === null ? Infinity : c.s.x) : -1);
    const sorted = [...cands].sort((a, b) => rank(a) - rank(b));
    const bind = sorted[0];
    const l = lines[i];
    const { s, target: t } = bind;
    const arithmetic = [
      `Limit: ${pc(t.limit)} (${t.source}) for ${t.label}.`,
      `Now: this substance is ${pc(bind.level)} of the finished product = ${pc(bind.level / t.limit)} of the limit.`,
      mode === 'as-weighed'
        ? `Concentrate as weighed without this line: D0 = ${g(Tot)} - ${g(l.weight)} = ${g(s.D0)} g (the whole concentrate counts as ${pc(share)} of the product).`
        : `Pure material without this line: D0 = ${g(Pu)} - ${g(l.dilution * l.weight)} = ${g(s.D0)} g (stress reading: only pure material counts as ${pc(share)}).`,
      `Pure substance from the other lines: O = ${g(s.O)} g.`,
      `Level(x) = ${pc(share)} x (${g(l.dilution)} x ${g(s.fi)} x x + ${g(s.O)}) / (${g(s.D0)} + ${g(s.k)} x x) must be at most ${pc(t.limit)}.`,
      `Rearranged: (${pc(share)} x ${g(l.dilution)} x ${g(s.fi)} - ${pc(t.limit)} x ${g(s.k)}) x x <= ${pc(t.limit)} x ${g(s.D0)} - ${pc(share)} x ${g(s.O)}, that is ${g(s.A)} x x <= ${g(s.B)}.`,
    ];
    let status: WhatIfRow['status'];
    let maxWeight: number | null;
    let changePct: number | undefined;
    if (!s.feasible) {
      status = 'infeasible'; maxWeight = null;
      arithmetic.push('The other lines alone already reach or exceed this limit: reducing this line cannot fix it. Change another line or the share.');
    } else if (s.x === null) {
      status = 'headroom'; maxWeight = null;
      arithmetic.push('This line cannot push the substance over the limit at any weight.');
    } else {
      maxWeight = s.x;
      status = s.x < l.weight ? 'reduce' : 'headroom';
      changePct = ((l.weight - s.x) / l.weight) * 100;
      arithmetic.push(`x <= ${g(s.B)} / ${g(s.A)} = ${g(s.x)} g. Now ${g(l.weight)} g: ${status === 'reduce' ? `reduce by ${changePct.toFixed(1)} %` : `room to add ${(-changePct).toFixed(1)} %`}.`);
    }
    rows.push({
      lineIndex: i, lineName: l.name, weight: l.weight, dilution: l.dilution, target: t, levelBefore: bind.level, utilisation: bind.level / t.limit,
      maxWeight, status, changePct, arithmetic,
      otherTargets: sorted.slice(1).map((c) => ({ label: `${c.target.label} (${c.target.source})`, maxWeight: c.s.feasible ? c.s.x : null })),
    });
  }
  return rows.sort((a, b) => b.utilisation - a.utilisation);
}

/* ---------- formula text and comparison ---------- */

const trim = (x: number) => String(+x.toFixed(6));

/** Normalised CSV (name, dilution as a fraction, weight in g): what a new version stores after an edit. */
export function formulaToText(lines: FormulaLine[]): string {
  return lines.map((l) => `${l.name.replace(/,/g, ' ')},${trim(l.dilution)},${trim(l.weight)}`).join('\n');
}

export function withWeight(lines: FormulaLine[], index: number, weight: number): FormulaLine[] {
  return lines.map((l, i) => (i === index ? { ...l, weight } : l));
}

export interface LineChange { name: string; before: { dilution: number; weight: number }; after: { dilution: number; weight: number } }
export interface FormulaDiff {
  added: { name: string; dilution: number; weight: number }[];
  removed: { name: string; dilution: number; weight: number }[];
  changed: LineChange[];
  unchanged: number;
}

/** Lines are matched by normalised name and occurrence number, so a repeated material is compared in order. */
export function compareFormulas(a: FormulaLine[], b: FormulaLine[]): FormulaDiff {
  const key = (lines: FormulaLine[]) => {
    const seen = new Map<string, number>();
    return lines.map((l) => { const n = normaliseForMatch(l.name) || l.name.toLowerCase(); const c = (seen.get(n) ?? 0) + 1; seen.set(n, c); return { k: `${n}#${c}`, l }; });
  };
  const ka = key(a), kb = key(b);
  const mb = new Map(kb.map((x) => [x.k, x.l]));
  const ma = new Map(ka.map((x) => [x.k, x.l]));
  const out: FormulaDiff = { added: [], removed: [], changed: [], unchanged: 0 };
  const eq = (x: number, y: number) => Math.abs(x - y) < 1e-9;
  for (const { k, l } of ka) {
    const o = mb.get(k);
    if (!o) out.removed.push({ name: l.name, dilution: l.dilution, weight: l.weight });
    else if (!eq(o.weight, l.weight) || !eq(o.dilution, l.dilution)) out.changed.push({ name: l.name, before: { dilution: l.dilution, weight: l.weight }, after: { dilution: o.dilution, weight: o.weight } });
    else out.unchanged++;
  }
  for (const { k, l } of kb) if (!ma.has(k)) out.added.push({ name: l.name, dilution: l.dilution, weight: l.weight });
  return out;
}
