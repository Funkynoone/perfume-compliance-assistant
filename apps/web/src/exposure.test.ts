import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { newMaterial, parseFormula } from '@pc/engine';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { autoCreateEntries, confirmAll, makeDictionary } from './autoMatch';
import { EXPOSURE_SOURCES, citationFor } from './exposureSources';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const dict = makeDictionary(packs);
const golden = (): Project => {
  const p = emptyProject();
  p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
  p.materials = confirmAll({ ...p, materials: autoCreateEntries(p, dict) });
  return p;
};

describe('exposure sources are options, never a default', () => {
  it('a fresh project has no daily amount, so every margin of safety stays blank', () => {
    const p = golden();
    expect(p.exposure.dailyAmountG).toBeUndefined();
    expect(p.exposureSourceId).toBeUndefined();
    const a = analyse(p, packs);
    expect(a.mos.length).toBeGreaterThan(0);
    for (const r of a.mos) { expect(r.status).toBe('needs-exposure'); expect(r.mos).toBeUndefined(); expect(r.sed).toBeUndefined(); }
  });
  it('a daily amount without a citation still gives no result; with a citation the table is computed', () => {
    const p = golden();
    p.exposure = { ...p.exposure, dailyAmountG: 1 };
    expect(analyse(p, packs).mos.every((r) => r.status === 'needs-exposure')).toBe(true);
    p.exposure = { ...p.exposure, sources: { ...p.exposure.sources, dailyAmountG: 'my own citation' } };
    const a = analyse(p, packs);
    expect(a.mos.every((r) => r.status === 'needs-data')).toBe(true);
    expect(a.mos.every((r) => r.sed !== undefined && r.podNeeded !== undefined)).toBe(true);
  });
  it('every source carries a citation with a page or table, exact figures and limitations', () => {
    expect(EXPOSURE_SOURCES.length).toBeGreaterThanOrEqual(5);
    for (const s of EXPOSURE_SOURCES) {
      expect(s.citation, s.id).toMatch(/p\.\s?\d+|Table|Food Chem|Regul/);
      expect(s.numbers.length, s.id).toBeGreaterThan(0);
      expect(s.limitations.length, s.id).toBeGreaterThan(0);
    }
  });
  it('only the sources that really state a value fill one, and the deodorant spray is labelled an analogy', () => {
    const fills = EXPOSURE_SOURCES.filter((s) => s.fills.dailyAmountG !== undefined);
    expect(fills.map((s) => s.id)).toEqual(['sccs-t3a-deo-spray']);
    expect(fills[0].kind).toBe('analogy');
    expect(fills[0].fills).toEqual({ dailyAmountG: 6.54, retention: 1 });
    expect(citationFor(fills[0], 'dailyAmountG')).toMatch(/by analogy/);
    for (const s of EXPOSURE_SOURCES.filter((x) => x.kind === 'to-read')) expect(s.fills).toEqual({});
  });
  it('choosing the analogy source and its figures computes SED from 6.54 g/day and is traceable', () => {
    const p = golden();
    const s = EXPOSURE_SOURCES.find((x) => x.id === 'sccs-t3a-deo-spray')!;
    p.exposure = { ...p.exposure, dailyAmountG: s.fills.dailyAmountG, retention: s.fills.retention!, sources: { ...p.exposure.sources, dailyAmountG: citationFor(s, 'dailyAmountG'), retention: citationFor(s, 'retention') } };
    const a = analyse(p, packs);
    const lin = a.mos.find((r) => r.cas === '78-70-6')!;
    expect(lin.sed).toBeCloseTo((lin.level * 6.54 * 1000 * 1 * 0.5) / 60, 9); // default absorption 50 %, body weight 60 kg
  });
});

describe('the printed SCCS and IFRA figures are in the source documents (when the downloads are present)', () => {
  const nog = fileURLToPath(new URL('../../../data-raw/sccs/nog12.txt', import.meta.url));
  it.skipIf(!existsSync(nog))('SCCS Table 3A deodorant spray row and footnote, Table 4 fragrance rows', () => {
    const t = readFileSync(nog, 'utf8');
    for (const f of ['6.54', '93.7', '23.5 %', '11.4%', 'Eau de toilette spray', 'Perfume spray', 'mostly a fraction of 1 (100%)']) expect(t, f).toContain(f);
  });
  const ifra = fileURLToPath(new URL('../../../data-raw/ifra/guidance.txt', import.meta.url));
  it.skipIf(!existsSync(ifra))('IFRA guidance Table 6 Category 4 row', () => {
    const t = readFileSync(ifra, 'utf8');
    expect(t).toContain('2.21');
    expect(t).toContain('Fine fragrance products');
  });
});

describe('tox workflow in the project model', () => {
  it('older projects without ttc or toxRead load with empty defaults', () => {
    const p = emptyProject();
    expect(p.ttc).toEqual([]);
    expect(p.toxRead).toEqual({});
  });
  it('a TTC choice reaches the analysis and is labelled a screen', () => {
    const p = golden();
    p.exposure = { ...p.exposure, dailyAmountG: 1, sources: { ...p.exposure.sources, dailyAmountG: 'c' } };
    p.ttc = [{ cas: '78-70-6', cramer: 'I', justification: 'simple structure', criteriaConfirmed: true, enteredOn: '2026-10-18', assessorConfirmed: true }];
    const a = analyse(p, packs);
    const lin = a.mos.find((r) => r.cas === '78-70-6')!;
    expect(['ttc-below', 'ttc-above']).toContain(lin.status);
    expect(a.mos.find((r) => r.cas !== '78-70-6')!.status).toBe('needs-data');
  });
  it('unused imports keep the model honest', () => { expect(newMaterial('x').type).toBe('single'); expect(parseFormula('a,1,1').lines).toHaveLength(1); });
});
