import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  computeFormula, ifraCheck, ncsCandidates, newMaterial, parseFormula, rollup, schiffFor, toRollupLibrary, typicalConstituents,
  type IfraStandard, type NcsRecord, type SchiffBase,
} from '../src';

// built by `npm run data:build` and `npm run data:ncs`; gitignored like the other packs
const pack = JSON.parse(readFileSync(new URL('../../datapacks/out/ifra-ncs.json', import.meta.url), 'utf8')) as { ncs: NcsRecord[]; schiff: SchiffBase[] };
const ifraPack = JSON.parse(readFileSync(new URL('../../datapacks/out/ifra-51.json', import.meta.url), 'utf8')) as { records: IfraStandard[] };
const rec = (n: string) => pack.ncs.find((r) => r.name === n)!;

describe('IFRA Annex on contributions from other sources: candidates for the naturals in the fixture', () => {
  it('finds the record for each natural, never automatically and never across kinds of product', () => {
    expect(ncsCandidates('Litsea cubeba fruit oil', pack.ncs)[0].record.name).toBe('Litsea cubeba oil');
    expect(ncsCandidates('Vetiver oil Haiti', pack.ncs)[0].record.name).toBe('Vetiver oil (all origins)');
    expect(ncsCandidates('Coriander seed oil', pack.ncs)[0]).toMatchObject({ how: 'same name', record: { name: 'Coriander seed oil' } });
    expect(ncsCandidates('Elemi resinoid', pack.ncs)[0].record.name).toBe('Elemi resinoid');
    // an oil is not offered for a resinoid and the other way round
    expect(ncsCandidates('Elemi resinoid', pack.ncs).map((c) => c.record.name)).not.toContain('Elemi oil');
    expect(ncsCandidates('Mystery base', pack.ncs)).toEqual([]);
  });
  it('typical levels are exactly the annex values, flagged as typical, and cover only restricted constituents', () => {
    const l = typicalConstituents(rec('Litsea cubeba oil'));
    expect(l.find((c) => c.cas === '5392-40-5')).toMatchObject({ fraction: 0.69, source: 'ifra-annex-typical' });
    expect(l.find((c) => c.cas === '106-24-1')!.fraction).toBeCloseTo(0.011, 9);
    expect(typicalConstituents(rec('Coriander seed oil'))).toEqual([{ cas: '106-24-1', name: 'Geraniol', fraction: 0.016, source: 'ifra-annex-typical' }]);
    expect(typicalConstituents(rec('Elemi resinoid')).map((c) => [c.cas, c.fraction])).toEqual([['93-15-2', 0.0009]]);
    expect(l.reduce((a, c) => a + c.fraction, 0)).toBeLessThan(1); // so the result is still marked incomplete
  });
});

describe('typical levels flow through the roll-up and the IFRA check', () => {
  it('litsea cubeba at 0.12 g of 8.946 g, 15 %: citral 0.1388 % of the product, 23 % of the IFRA citral limit', () => {
    const lines = parseFormula('Litsea cubeba fruit oil,1,0.12\nOther,1,8.826').lines;
    const m = newMaterial('Litsea cubeba fruit oil', 'natural');
    m.constituents = typicalConstituents(rec('Litsea cubeba oil'));
    const roll = rollup(computeFormula(lines, 0.15), toRollupLibrary(lines, [m]));
    const citral = roll.byCas.get('5392-40-5')!.level;
    expect(citral * 100).toBeCloseTo((0.12 * 0.69) / 8.946 * 15, 6);
    expect(roll.incomplete).toContain('Litsea cubeba fruit oil');
    const row = ifraCheck(roll, ifraPack.records).find((r) => r.id === 'IFRA_STD_021')!;
    expect(row.status).toBe('pass');
    expect(row.utilisation!).toBeCloseTo(citral / 0.006, 9);
  });
});

describe('Schiff bases count as their restricted aldehyde (Guidance 1.1)', () => {
  it('citral-methyl anthranilate (67801-47-2) adds 53.3 % of its level as citral, in addition to itself', () => {
    const f = schiffFor('67801-47-2', pack.schiff);
    expect(f).toHaveLength(1);
    expect(f[0].aldehydeCas).toBe('5392-40-5');
    expect(f[0].fraction).toBeCloseTo(0.533, 9);
    expect(f[0].schiffBase).toMatch(/Citral-methyl anthranilate/);
    const lines = parseFormula('Schiff,1,1\nOther,1,9').lines;
    const m = newMaterial('Schiff', 'single', { cas: '67801-47-2' });
    const roll = rollup(computeFormula(lines, 0.1), toRollupLibrary(lines, [m], pack.schiff));
    expect(roll.byCas.get('67801-47-2')!.level).toBeCloseTo(0.01, 9);
    expect(roll.byCas.get('5392-40-5')!.level).toBeCloseTo(0.01 * 0.533, 9);
  });
  it('without the table nothing is added; unrelated CAS add nothing', () => {
    expect(schiffFor('67801-47-2', undefined)).toEqual([]);
    expect(schiffFor('78-70-6', pack.schiff)).toEqual([]);
    expect(pack.schiff.length).toBe(16);
  });
});

describe('IFRA prohibited substances: traces and impurities need the assessor, never a silent pass', () => {
  const std = ifraPack.records.find((s) => s.kinds.length === 1 && s.kinds[0] === 'Prohibition' && s.cas.length);
  it('presence is "present-prohibited"; a recorded justification keeps it visible as "justified"', () => {
    const roll = rollup(computeFormula(parseFormula('X,1,1\nY,1,9').lines, 0.1), { X: { name: 'X', cas: std!.cas[0] } });
    expect(ifraCheck(roll, ifraPack.records).find((r) => r.id === std!.id)!.status).toBe('present-prohibited');
    const j = ifraCheck(roll, ifraPack.records, { [`ifra:${std!.id}`]: 'impurity 2 ppm, supplier CoA, ALARA' }).find((r) => r.id === std!.id)!;
    expect(j.status).toBe('justified');
    expect(j.justification).toMatch(/ALARA/);
  });
  it('a justification does not turn a restriction that is exceeded into a pass', () => {
    const iso = ifraPack.records.find((s) => s.id === 'IFRA_STD_048')!;
    const roll = rollup(computeFormula(parseFormula('Isoeugenol,1,1\nY,1,0.2').lines, 1), { Isoeugenol: { name: 'Isoeugenol', cas: '97-54-1' } });
    expect(ifraCheck(roll, [iso], { 'ifra:IFRA_STD_048': 'x' })[0].status).toBe('fail');
  });
});
