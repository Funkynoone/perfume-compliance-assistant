import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareFormulas, computeFormula, formulaToText, parseFormula, rollup, whatIfReductions, withWeight, type LimitTarget, type MaterialLibrary } from '../src';

const golden = parseFormula(readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8')).lines;
const cas: Record<string, string> = { Isoeugenol: '97-54-1', 'Hedione HC': '24851-98-7', 'Hedione (Firmenich)': '24851-98-7', Coumarin: '91-64-5', 'Total damascenone': '23696-85-7' };
const lib: MaterialLibrary = Object.fromEntries(Object.entries(cas).map(([n, c]) => [n, { name: n, cas: c }]));
const iso = (limit: number, source: string): LimitTarget => ({ id: source, label: 'Isoeugenol', cas: ['97-54-1', '5932-68-3'], limit, source });
const levelOf = (lines: typeof golden, c: string, share = 0.15, mode: 'as-weighed' | 'pure-only' = 'as-weighed') => rollup(computeFormula(lines, share, mode), lib).byCas.get(c)?.level ?? 0;

describe('what-if: maximum weight under the strictest limit', () => {
  const targets = [iso(0.0011, 'IFRA STD 048, Category 4'), iso(0.0002, 'EU Annex III entry 73, Other products')];
  const rows = whatIfReductions({ lines: golden, lib, share: 0.15, mode: 'as-weighed', targets });
  const row = rows.find((r) => r.lineName === 'Isoeugenol')!;

  it('isoeugenol in the golden formula: about 0.0119 g instead of 0.036 g, bound by the EU cap', () => {
    expect(row.status).toBe('reduce');
    expect(row.target.source).toMatch(/EU Annex III entry 73/);
    expect(row.maxWeight!).toBeCloseTo(0.011896, 5);
    expect(row.maxWeight!).toBeCloseTo(0.0119, 4);
    expect(row.changePct!).toBeCloseTo(66.96, 1);
    expect(row.levelBefore * 100).toBeCloseTo(0.0604, 4);
    expect(row.otherTargets[0].label).toMatch(/IFRA/);
    expect(row.otherTargets[0].maxWeight!).toBeGreaterThan(row.maxWeight!); // the looser IFRA limit would allow more
  });
  it('shows the arithmetic with the numbers in it', () => {
    const t = row.arithmetic.join('\n');
    expect(t).toMatch(/D0 = 8\.946 - 0\.03600 = 8\.910 g/);
    expect(t).toMatch(/O = 0\.000 g|O = 0 g|O = 0\.0000 g/);
    expect(t).toMatch(/x <= .* = 0\.01190 g|x <= .* = 0\.011/);
    expect(t).toMatch(/reduce by 67\.0 %/);
  });
  it('applying the maximum weight lands exactly on the limit; a little more fails; a little less passes', () => {
    const at = withWeight(golden, row.lineIndex, row.maxWeight!);
    expect(levelOf(at, '97-54-1')).toBeCloseTo(0.0002, 12);
    expect(levelOf(withWeight(golden, row.lineIndex, row.maxWeight! * 1.01), '97-54-1')).toBeGreaterThan(0.0002);
    expect(levelOf(withWeight(golden, row.lineIndex, row.maxWeight! * 0.99), '97-54-1')).toBeLessThan(0.0002);
  });
  it('a reduction lowers the level of the substance it feeds', () => {
    const before = levelOf(golden, '97-54-1');
    const after = levelOf(withWeight(golden, row.lineIndex, row.maxWeight!), '97-54-1');
    expect(after).toBeLessThan(before);
    expect(after).toBeLessThanOrEqual(0.0002 + 1e-12);
  });
  it('lines that are not flagged are not reported', () => {
    expect(rows.map((r) => r.lineName)).toEqual(['Isoeugenol']);
  });
});

describe('what-if: several lines, headroom, infeasible, pure-only', () => {
  const lines = parseFormula('Hedione HC,1,0.6\nHedione (Firmenich),1,0.6\nOther,1,7.746').lines;
  const t: LimitTarget = { id: 'h', label: 'Hedione', cas: ['24851-98-7'], limit: 0.015, source: 'test limit' };
  it('each contributing line is solved holding the other constant', () => {
    const rows = whatIfReductions({ lines, lib, share: 0.15, mode: 'as-weighed', targets: [t] }); // level 2.01 % against 1.5 %
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.status).toBe('reduce');
      const edited = withWeight(lines, r.lineIndex, r.maxWeight!);
      expect(levelOf(edited, '24851-98-7')).toBeCloseTo(0.015, 12);
    }
  });
  it('near-limit substances report headroom instead of a reduction', () => {
    const lim = { ...t, limit: 0.0235 }; // level 2.0121 % is 85.6 % of 2.35 %
    const rows = whatIfReductions({ lines, lib, share: 0.15, mode: 'as-weighed', targets: [lim] });
    expect(rows[0].utilisation).toBeCloseTo(0.8562, 3);
    expect(rows[0].status).toBe('headroom');
    expect(rows[0].maxWeight!).toBeGreaterThan(rows[0].weight);
    expect(rows[0].changePct!).toBeLessThan(0);
  });
  it('below 80 % of the limit nothing is reported', () => {
    expect(whatIfReductions({ lines, lib, share: 0.15, mode: 'as-weighed', targets: [{ ...t, limit: 0.03 }] })).toEqual([]);
  });
  it('infeasible when the other lines alone exceed the limit', () => {
    const rows = whatIfReductions({ lines, lib, share: 0.15, mode: 'as-weighed', targets: [{ ...t, limit: 0.0005 }] });
    expect(rows.every((r) => r.status === 'infeasible' && r.maxWeight === null)).toBe(true);
    expect(rows[0].arithmetic.join(' ')).toMatch(/other lines alone/);
  });
  it('pure-only stress reading uses the pure total in the arithmetic and still lands on the limit', () => {
    const diluted = parseFormula('Isoeugenol,0.1,0.36\nOther,1,8.55').lines;
    const tt: LimitTarget = iso(0.0002, 'EU');
    const rows = whatIfReductions({ lines: diluted, lib, share: 0.15, mode: 'pure-only', targets: [tt] });
    expect(rows).toHaveLength(1);
    expect(rows[0].arithmetic.join(' ')).toMatch(/Pure material without this line/);
    expect(levelOf(withWeight(diluted, 0, rows[0].maxWeight!), '97-54-1', 0.15, 'pure-only')).toBeCloseTo(0.0002, 12);
  });
  it('group limits count every member CAS', () => {
    const l2 = parseFormula('Hedione HC,1,0.6\nCoumarin,1,0.6\nOther,1,7.746').lines;
    const group: LimitTarget = { id: 'g', label: 'Group', cas: ['24851-98-7', '91-64-5'], limit: 0.02, source: 'group' };
    const rows = whatIfReductions({ lines: l2, lib, share: 0.15, mode: 'as-weighed', targets: [group] });
    expect(rows).toHaveLength(2);
    const r = rows[0];
    const edited = withWeight(l2, r.lineIndex, r.maxWeight!);
    const sum = levelOf(edited, '24851-98-7') + levelOf(edited, '91-64-5');
    expect(sum).toBeCloseTo(0.02, 12);
  });
});

describe('formula text and comparison', () => {
  it('formulaToText round-trips through the parser', () => {
    const back = parseFormula(formulaToText(golden)).lines;
    expect(back).toHaveLength(golden.length);
    for (let i = 0; i < golden.length; i++) { expect(back[i].name.replace(/,/g, ' ')).toBe(golden[i].name.replace(/,/g, ' ')); expect(back[i].weight).toBeCloseTo(golden[i].weight, 6); expect(back[i].dilution).toBeCloseTo(golden[i].dilution, 6); }
  });
  it('lists exactly the changed lines and nothing else', () => {
    const a = parseFormula('Linalool,1,0.28\nCoumarin,1,0.063\nIsoeugenol,1,0.036\nHedione HC,1,0.6').lines;
    const b = parseFormula('Linalool,1,0.28\nCoumarin,1,0.05\nHedione HC,1,0.6\nGeraniol,1,0.02').lines;
    const d = compareFormulas(a, b);
    expect(d.changed).toEqual([{ name: 'Coumarin', before: { dilution: 1, weight: 0.063 }, after: { dilution: 1, weight: 0.05 } }]);
    expect(d.removed).toEqual([{ name: 'Isoeugenol', dilution: 1, weight: 0.036 }]);
    expect(d.added).toEqual([{ name: 'Geraniol', dilution: 1, weight: 0.02 }]);
    expect(d.unchanged).toBe(2);
  });
  it('a dilution change counts as a change; supplier brackets and case do not rename a line', () => {
    const d = compareFormulas(parseFormula('Hedione (Firmenich),1,0.6\nElemi resinoid,0.1,0.8').lines, parseFormula('hedione,1,0.6\nElemi resinoid,0.2,0.8').lines);
    expect(d.changed.map((c) => c.name)).toEqual(['Elemi resinoid']);
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
  });
  it('identical formulas have no differences; a repeated material is compared in order', () => {
    expect(compareFormulas(golden, golden)).toMatchObject({ added: [], removed: [], changed: [], unchanged: 51 });
    const a = parseFormula('Hedione HC,1,0.6\nHedione HC,1,0.5').lines;
    const b = parseFormula('Hedione HC,1,0.6\nHedione HC,1,0.4').lines;
    expect(compareFormulas(a, b).changed).toHaveLength(1);
  });
});
