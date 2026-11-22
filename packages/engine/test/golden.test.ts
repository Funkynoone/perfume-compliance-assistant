import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { allergenByEntry, allergenDeclaration, annexCheck, buildAnnexIndex, computeFormula, ifraCheck, marginOfSafety, parseFormula, rollup } from '../src';
import type { IfraStandard, MaterialLibrary } from '../src';

// TEST FIXTURE ONLY. Limits come from plan section 4.1 and are [U] until the
// Phase 1 importer re-derives them from the IFRA 51 PDFs. CAS numbers below are
// fixture inputs [U]: verify against supplier SDS / the standards before real use.
const std = (id: string, title: string, cas: string[], cat4: number, group = false): IfraStandard =>
  ({ id, title, kinds: ['Restriction'], cas, cat4Limit: cat4 / 100, group, provenance: 'plan 4.1 [U]' });
const standards: IfraStandard[] = [
  std('048', 'Isoeugenol', ['97-54-1'], 0.11),
  std('023', 'Coumarin', ['91-64-5'], 1.5),
  std('037', 'Geraniol', ['106-24-1'], 4.7),
  std('042', 'Hexyl salicylate', ['6259-76-3'], 6.5),
  std('059', 'Helional', ['1205-17-0'], 2.6),
  std('028', 'Cashmeran', ['33704-61-9'], 3.8),
  std('068', 'OTNE', ['54464-57-2'], 20),
  std('077', 'Rose ketones (partial CAS list)', ['23696-85-7'], 0.043, true),
  std('063', 'Methyl ionones (partial CAS list)', ['127-51-5'], 30, true),
];
const lib: MaterialLibrary = Object.fromEntries(
  ([
    ['Iso E Super (IFF)', '54464-57-2'], ['Hedione HC', '24851-98-7'], ['Hedione (Firmenich)', '24851-98-7'],
    ['Linalool', '78-70-6'], ['Helional (IFF)', '1205-17-0'], ['Cashmeran (IFF)', '33704-61-9'],
    ['Coumarin', '91-64-5'], ['Isoraldeine 95', '127-51-5'], ['Isoeugenol', '97-54-1'],
    ['Hexyl salicylate', '6259-76-3'], ['Geraniol', '106-24-1'], ['Total damascenone', '23696-85-7'], ['Tonalid', '1506-02-1'],
  ] as const).map(([name, cas]) => [name, { name, cas, casVerified: false }]), // explicit: none of these CAS numbers is verified from a supplier document
);

const { lines, rejected } = parseFormula(readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8'));
const totals = computeFormula(lines, 0.15);
const roll = rollup(totals, lib);
const pct = (cas: string) => (roll.byCas.get(cas)?.level ?? 0) * 100;

describe('golden fixture', () => {
  it('parses all 51 lines', () => { expect(lines.length).toBe(51); expect(rejected).toEqual([]); });
  it('totals', () => {
    expect(totals.concentrateTotal).toBeCloseTo(8.946, 9);
    expect(totals.pureTotal).toBeCloseTo(7.464, 9);
  });
  it('merges duplicate Hedione by CAS', () => expect(pct('24851-98-7')).toBeCloseTo(2.0121, 4));
  it('levels', () => {
    expect(pct('54464-57-2')).toBeCloseTo(1.8444, 4);
    expect(pct('1205-17-0')).toBeCloseTo(0.4041, 4);
    expect(pct('91-64-5')).toBeCloseTo(0.1056, 4);
    expect(pct('97-54-1')).toBeCloseTo(0.0604, 4);
    expect(pct('23696-85-7')).toBeCloseTo(0.0034, 4);
    expect(pct('78-70-6')).toBeCloseTo(0.4695, 4);
  });
  it('IFRA utilisation, no fails', () => {
    const rows = ifraCheck(roll, standards);
    const u = (id: string) => rows.find((r) => r.id === id)!.utilisation! * 100;
    expect(u('068')).toBeCloseTo(9.2, 1);
    expect(u('059')).toBeCloseTo(15.5, 1);
    expect(u('023')).toBeCloseTo(7.0, 1);
    expect(u('048')).toBeCloseTo(54.9, 1);
    expect(u('077')).toBeCloseTo(7.8, 1);
    expect(u('028')).toBeCloseTo(2.8, 1);
    expect(u('037')).toBeCloseTo(0.7, 1);
    expect(u('042')).toBeCloseTo(0.5, 1);
    expect(u('063')).toBeCloseTo(0.3, 1);
    expect(rows.some((r) => r.status === 'fail')).toBe(false);
  });
  it('allergens above 0.001%', () => {
    const cas = allergenDeclaration(roll, ['78-70-6', '106-24-1', '91-64-5', '97-54-1']).map((a) => a.cas);
    expect(cas).toHaveLength(4);
  });
  it('flags unidentified materials instead of passing them', () => {
    expect(roll.unidentified).toContain('Ambroxan');
    expect(roll.unidentified).toContain('Litsea cubeba fruit oil');
  });
  it('MoS with dummy values', () => {
    const r = marginOfSafety(roll.byCas.get('24851-98-7')!.level, 50, { dailyAmountG: 1, retention: 1, absorption: 1, bodyWeightKg: 60, targetMos: 100 });
    expect(r.sed).toBeCloseTo(0.3353, 4);
    expect(r.mos).toBeCloseTo(149.1, 1);
    expect(r.podNeeded).toBeCloseTo(33.53, 2);
  });
  it('REGRESSION: isoeugenol is 0.0604 % against the Annex III cap of 0.02 % (FAIL) while IFRA Category 4 passes', () => {
    // Annex III entry 73, "(b) Other products", maximum concentration 0,02 %: consolidated Regulation (EC) 1223/2009, 18.05.2026.
    const eu = JSON.parse(readFileSync(new URL('../../datapacks/out/eu-annexes.json', import.meta.url), 'utf8'));
    const f = annexCheck(roll, { index: buildAnnexIndex(eu.records) }).find((x) => x.annex === 'III' && x.ref === '73')!;
    expect(f.level * 100).toBeCloseTo(0.0604, 4);
    expect(f.cap).toBeCloseTo(0.0002, 9);
    expect(f.status).toBe('fail');
    const ifra = ifraCheck(roll, standards).find((r) => r.id === '048')!;
    expect(ifra.status).toBe('pass');
    expect(ifra.utilisation! * 100).toBeCloseTo(54.9, 1);
  });
  it('declares allergens by Annex III entry from the built pack', () => {
    const pack = JSON.parse(readFileSync(new URL('../../datapacks/out/allergens.json', import.meta.url), 'utf8'));
    expect(pack.records).toHaveLength(81);
    const rows = allergenByEntry(roll, pack.records);
    const names = rows.filter((r) => r.declare).map((r) => r.inci);
    for (const n of ['Linalool', 'Geraniol', 'Coumarin', 'Isoeugenol', 'alpha-Isomethyl ionone']) expect(names, n).toContain(n);
    expect(names).toContain('Rose Ketones'); // damascenone 0.0034 % > 0.001 %, declared under group name
    expect(rows.find((r) => r.inci === 'Linalool')!.level * 100).toBeCloseTo(0.4695, 4);
  });
});
