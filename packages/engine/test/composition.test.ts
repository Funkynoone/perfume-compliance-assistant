import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  acceptComposition, buildDictionary, checkConstituents, compositionCoverage, compositionStatus, computeFormula, constituentsKey, importToConstituents, newMaterial, parseCompositionImport,
  parseFormula, readAmounts, resolveImportRows, rollup, toRollupLibrary, typicalConstituents,
  type Constituent, type MaterialRecord, type NcsRecord, type SubstanceEntry,
} from '../src';

const dict = buildDictionary((JSON.parse(readFileSync(new URL('../../datapacks/out/substances.json', import.meta.url), 'utf8')) as { records: SubstanceEntry[] }).records);
const ncs = (JSON.parse(readFileSync(new URL('../../datapacks/out/ifra-ncs.json', import.meta.url), 'utf8')) as { ncs: NcsRecord[] }).ncs;
const TODAY = '2026-10-18';

describe('range reading rule', () => {
  it('one value is typical, min and max; a range gets the midpoint; "<x" gets half of x; three columns are min, typical, max', () => {
    expect(readAmounts(['12.5 %'])).toEqual({ min: 12.5, typical: 12.5, max: 12.5 });
    expect(readAmounts(['10 - 20'])).toEqual({ min: 10, max: 20, typical: 15 });
    expect(readAmounts(['≥ 25 - < 50 %'])).toEqual({ min: 25, max: 50, typical: 37.5 });
    expect(readAmounts(['< 1'])).toEqual({ min: 0, max: 1, typical: 0.5 });
    expect(readAmounts(['5', '8', '12'])).toEqual({ min: 5, typical: 8, max: 12 });
    expect(readAmounts(['5', '12'])).toEqual({ min: 5, max: 12, typical: 8.5 });
    expect(readAmounts(['12', '5', '8']).error).toMatch(/ascending/);
    expect(readAmounts(['trace']).error).toMatch(/no percentage/);
  });
});

describe('composition table import', () => {
  const text = [
    'Name\tCAS\t%',
    'Citral\t5392-40-5\t60 - 75',
    'Geraniol; 106-24-1; 1,1',
    'Limonene (138-86-3) 8',
    'Linalol\t\t0.5',
    'Citral\t5392-40-6\t5',
    'Mystery oil fraction\t\t2',
    'Water\t7732-18-5',
    'Pinene\t80-56-8\t120',
  ].join('\n');
  const rows = parseCompositionImport(text);
  it('skips the header, reads any column order, and reports what it cannot read', () => {
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatchObject({ name: 'Citral', cas: '5392-40-5', min: 60, max: 75, typical: 67.5, errors: [] });
    expect(rows[1]).toMatchObject({ cas: '106-24-1', typical: 1.1 });
    expect(rows[2]).toMatchObject({ name: 'Limonene', cas: '138-86-3', typical: 8 });
    expect(rows[4].errors.join()).toMatch(/not a valid CAS/);
    expect(rows[6].errors.join()).toMatch(/no percentage/);
    expect(rows[7].errors.join()).toMatch(/above 100/);
  });
  it('maps name-only rows to dictionary candidates and never applies them silently', () => {
    const r = resolveImportRows(rows, dict);
    expect(r[0].state).toBe('cas');
    expect(r[4].state).toBe('invalid');
    const linalol = r[3];
    expect(['matched', 'pick']).toContain(linalol.state);
    expect(linalol.candidates.some((c) => c.cas === '78-70-6')).toBe(true);
    expect(linalol.cas).toBeUndefined(); // the row itself still has no CAS until the owner confirms
    expect(r[5].state).toBe('unmatched');
  });
  it('resolved rows become constituents with min, typical and max as fractions, flagged as supplier data', () => {
    const c = importToConstituents([{ cas: '5392-40-5', name: 'Citral', min: 60, typical: 67.5, max: 75 }]);
    expect(c[0]).toMatchObject({ cas: '5392-40-5', fraction: 0.675, min: 0.6, max: 0.75, source: 'supplier' });
  });
});

describe('ranges in the roll-up: the maximum is the worst case', () => {
  const lines = parseFormula('Litsea,1,1\nOther,1,9').lines;
  const base = (): MaterialRecord => newMaterial('Litsea', 'natural');
  const run = (m: MaterialRecord, basis: 'typical' | 'max') => rollup(computeFormula(lines, 0.1), toRollupLibrary(lines, [m], undefined, basis));
  const cit: Constituent = { cas: '5392-40-5', fraction: 0.675, min: 0.6, max: 0.75, source: 'supplier' };
  it('worst case uses max, typical uses the typical value, and both are exact', () => {
    const m = { ...base(), constituents: [cit] };
    expect(run(m, 'typical').byCas.get('5392-40-5')!.level).toBeCloseTo(0.01 * 0.675, 12);
    expect(run(m, 'max').byCas.get('5392-40-5')!.level).toBeCloseTo(0.01 * 0.75, 12);
  });
  it('a range never lowers the worst case: max level >= typical level for any table, and the same table without ranges gives typical = max', () => {
    for (const [f, lo, hi] of [[0.5, 0.4, 0.6], [0.02, 0, 0.04], [0.3, 0.3, 0.3], [0.0005, 0, 0.001]]) {
      const m = { ...base(), constituents: [{ cas: '106-24-1', fraction: f, min: lo, max: hi, source: 'supplier' as const }] };
      expect(run(m, 'max').byCas.get('106-24-1')!.level).toBeGreaterThanOrEqual(run(m, 'typical').byCas.get('106-24-1')!.level);
    }
    const plain = { ...base(), constituents: [{ cas: '106-24-1', fraction: 0.3, source: 'supplier' as const }] };
    expect(run(plain, 'max').byCas.get('106-24-1')!.level).toBe(run(plain, 'typical').byCas.get('106-24-1')!.level);
  });
  it('adding a constituent raises the dependent sum for its CAS, in both readings', () => {
    const one = { ...base(), constituents: [cit] };
    const two = { ...base(), constituents: [cit, { cas: '5392-40-5', name: 'Citral (second lot)', fraction: 0.1, max: 0.12, source: 'supplier' as const }] };
    // the same CAS twice is merged, not dropped: ranges add up too
    expect(run(two, 'typical').byCas.get('5392-40-5')!.level).toBeGreaterThan(run(one, 'typical').byCas.get('5392-40-5')!.level);
    expect(run(two, 'max').byCas.get('5392-40-5')!.level).toBeGreaterThan(run(one, 'max').byCas.get('5392-40-5')!.level);
    // a new CAS adds a new sum without changing the old one
    const three = { ...base(), constituents: [cit, { cas: '106-24-1', fraction: 0.011, source: 'supplier' as const }] };
    expect(run(three, 'max').byCas.get('106-24-1')!.level).toBeGreaterThan(0);
    expect(run(three, 'max').byCas.get('5392-40-5')!.level).toBe(run(one, 'max').byCas.get('5392-40-5')!.level);
  });
  it('merging duplicate CAS adds minimum and maximum as well', () => {
    const { merged } = checkConstituents([cit, { cas: '5392-40-5', fraction: 0.1, min: 0.05, max: 0.12, source: 'supplier' }]);
    expect(merged[0]).toMatchObject({ min: 0.65, max: 0.87 });
    expect(merged[0].fraction).toBeCloseTo(0.775, 12);
  });
});

describe('coverage and acceptance', () => {
  const mk = (rows: Constituent[]): MaterialRecord => ({ ...newMaterial('Oil', 'natural'), constituents: rows });
  const c = (cas: string, f: number, max?: number): Constituent => ({ cas, fraction: f, ...(max !== undefined ? { max } : {}), source: 'supplier' });
  it('reports the share of the weight accounted for, at typical and at maximum', () => {
    const m = mk([c('5392-40-5', 0.6, 0.7), c('106-24-1', 0.2)]);
    const cov = compositionCoverage(m);
    expect(cov.typical).toBeCloseTo(0.8, 12);
    expect(cov.max).toBeCloseTo(0.9, 12);
    expect(cov.listed).toBe(2);
  });
  it('below the threshold the material is incomplete and cannot be accepted', () => {
    const m = mk([c('5392-40-5', 0.6), c('106-24-1', 0.2)]);
    expect(compositionStatus(m).state).toBe('incomplete');
    expect(compositionStatus(m).belowThreshold).toBe(true);
    const r = acceptComposition(m, TODAY, 'A');
    expect(r.errors.join()).toMatch(/below the 90 % threshold/);
    expect(r.material.compositionAccepted).toBeUndefined();
    expect(compositionStatus(m, 0.75).state).toBe('unaccepted'); // a lower threshold chosen by the assessor
  });
  it('no constituents: state none; a table at or above the threshold waits for acceptance, then is accepted', () => {
    expect(compositionStatus(mk([])).state).toBe('none');
    const m = mk([c('5392-40-5', 0.7), c('106-24-1', 0.25)]);
    expect(compositionStatus(m).state).toBe('unaccepted');
    const ok = acceptComposition(m, TODAY, 'Assessor');
    expect(ok.errors).toEqual([]);
    expect(compositionStatus(ok.material).state).toBe('accepted');
  });
  it('an acceptance lapses when the table is edited', () => {
    const ok = acceptComposition(mk([c('5392-40-5', 0.7), c('106-24-1', 0.25)]), TODAY, 'A').material;
    expect(compositionStatus({ ...ok, constituents: [...ok.constituents, c('78-70-6', 0.01)] }).state).toBe('unaccepted');
    expect(compositionStatus({ ...ok, constituents: ok.constituents.map((x) => ({ ...x, max: 0.99 })) }).reasons.join()).toMatch(/changed after/);
    expect(constituentsKey(ok.constituents)).toBe(constituentsKey([...ok.constituents].reverse()));
  });
  it('IFRA typical levels are never a composition, even if they happened to cover 90 %', () => {
    const typ = typicalConstituents(ncs.find((r) => r.name === 'Litsea cubeba oil')!);
    const m = mk(typ.map((x, i) => ({ ...x, fraction: i === 0 ? 0.95 : x.fraction })));
    const r = acceptComposition(m, TODAY, 'A');
    expect(r.errors.join()).toMatch(/typical levels cover only IFRA-restricted/);
  });
  it('constituents adding up to more than 100 % are refused', () => {
    expect(acceptComposition(mk([c('5392-40-5', 0.7), c('106-24-1', 0.5)]), TODAY, 'A').errors.join()).toMatch(/more than 100/);
  });
});
