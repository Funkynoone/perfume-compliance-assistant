import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { acceptComposition, captureSds, newMaterial, typicalConstituents, type Constituent, type MaterialRecord, type NcsRecord } from '@pc/engine';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { docCpsrA, docLabelPack, unresolvedItems } from './report';
import { decisionPoints } from './review';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
  ncs: read('../../../packages/datapacks/out/ifra-ncs.json'),
};
const TODAY = '2026-10-18';
const c = (cas: string, fraction: number, extra: Partial<Constituent> = {}): Constituent => ({ cas, fraction, source: 'supplier', ...extra });

/** A formula of one single material and one natural; everything identified. */
function small(constituents: Constituent[], accept = true): Project {
  const p = emptyProject();
  p.formulaText = 'Linalool,1,1\nLitsea,1,1\nBase,1,8';
  const verify = (m: MaterialRecord) => captureSds(m, { document: 'Acme SDS', date: '2026-09-01', cas: m.cas, composition: m.type === 'single' ? [] : m.constituents.map((x) => ({ cas: x.cas })) }, TODAY).material;
  let nat = { ...newMaterial('Litsea', 'natural'), constituents };
  if (accept) nat = acceptComposition(nat, TODAY, 'Assessor').material;
  p.materials = [
    verify(newMaterial('Linalool', 'single', { cas: '78-70-6' })),
    nat,
    verify(newMaterial('Base', 'single', { cas: '64-17-5' })),
  ];
  return p;
}
const FILL = c('138-86-3', 0.95);

describe('the "minimums only" banner', () => {
  it('stays while a natural has no composition, an unaccepted one, or an incomplete one', () => {
    expect(analyse(small([]), packs).allergensAreMinimums).toBe(true);
    expect(analyse(small([FILL], false), packs).allergensAreMinimums).toBe(true);
    const thin = analyse(small([c('138-86-3', 0.8)]), packs);
    expect(thin.allergensAreMinimums).toBe(true);
    expect(thin.composition[0]).toMatchObject({ state: 'incomplete', belowThreshold: true });
  });
  it('goes only when every natural, mixture and base has an accepted composition and nothing is unidentified', () => {
    const a = analyse(small([FILL, c('106-24-1', 0.0005, { max: 0.002 })]), packs);
    expect(a.composition.map((x) => x.state)).toEqual(['accepted']);
    expect(a.notChecked).toEqual([]);
    expect(a.allergensAreMinimums).toBe(false);
    expect(JSON.stringify(docLabelPack(a, small([]), packs, 'h', TODAY).blocks)).not.toContain('Levels are minimums');
  });
  it('comes back when an accepted table is edited, when a second natural has none, or when a formula line is unidentified', () => {
    const p = small([FILL]);
    p.materials[1] = { ...p.materials[1], constituents: [FILL, c('78-70-6', 0.01)] };
    expect(analyse(p, packs).allergensAreMinimums).toBe(true);
    const q = small([FILL]);
    q.formulaText += '\nVetiver,1,1';
    q.materials.push(newMaterial('Vetiver', 'natural'));
    expect(analyse(q, packs).allergensAreMinimums).toBe(true);
    const r = small([FILL]);
    r.formulaText += '\nUnknown thing,1,1';
    expect(analyse(r, packs).allergensAreMinimums).toBe(true);
  });
  it('IFRA typical levels never lift the banner', () => {
    const rec = (packs.ncs!.ncs as NcsRecord[]).find((x) => x.name === 'Litsea cubeba oil')!;
    const p = small(typicalConstituents(rec), false);
    p.materials[1] = { ...p.materials[1], typicalLevelsFrom: rec.name, compositionAccepted: { date: TODAY, key: 'x' } };
    expect(analyse(p, packs).allergensAreMinimums).toBe(true);
  });
});

describe('worst case and typical are both computed and both shown', () => {
  const a = analyse(small([FILL, c('106-24-1', 0.0005, { max: 0.002 }), c('5392-40-5', 0.03, { min: 0.02, max: 0.05 })]), packs);
  it('limit checks use the maximum; the typical level is kept beside it', () => {
    const geraniol = a.ifra.find((r) => r.title.toLowerCase().includes('geraniol'))!;
    expect(geraniol.level).toBeGreaterThan(geraniol.levelTypical);
    for (const r of a.ifra) expect(r.level).toBeGreaterThanOrEqual(r.levelTypical - 1e-15);
    for (const f of a.annex) expect(f.level).toBeGreaterThanOrEqual(f.levelTypical - 1e-15);
  });
  it('the label list uses the typical value and flags what would be declared only at the maximum', () => {
    const ger = a.allergens.find((r) => r.inci.toLowerCase() === 'geraniol')!;
    expect(ger.declare).toBe(false);
    expect(ger.declareWorstCase).toBe(true);
    expect(ger.levelMax).toBeGreaterThan(ger.level);
    const cit = a.allergens.find((r) => r.inci.toLowerCase() === 'citral')!;
    expect(cit.declare).toBe(true);
    const text = JSON.stringify(docLabelPack(a, small([]), packs, 'h', TODAY).blocks);
    expect(text).toContain('Not on the label list at typical values');
  });
  it('a range never lowers the worst case: removing the ranges (typical = max) cannot raise it above the ranged result', () => {
    const noRange = analyse(small([FILL, c('106-24-1', 0.0005), c('5392-40-5', 0.03)]), packs);
    for (const r of noRange.ifra) {
      const ranged = a.ifra.find((x) => x.id === r.id);
      if (ranged) expect(ranged.level).toBeGreaterThanOrEqual(r.level - 1e-15);
    }
  });
  it('the documents show coverage, both readings and the rule', () => {
    const p = small([FILL, c('106-24-1', 0.0005, { max: 0.002 })]);
    const an = analyse(p, packs);
    const txt = JSON.stringify(docCpsrA(an, p, packs, 'h', TODAY).blocks) + JSON.stringify(decisionPoints(an, p, packs));
    expect(txt).toContain('Composition coverage');
    expect(txt).toContain('Maximum coverage');
    expect(txt).toContain('limits use the maximum');
    const thinP = small([c('138-86-3', 0.8)]);
    expect(JSON.stringify(unresolvedItems(analyse(thinP, packs), thinP))).toContain('COMPOSITION NOT ACCEPTED: Litsea (incomplete, 80 % of the weight listed)');
  });
});

describe('coverage threshold is the assessor setting', () => {
  it('a lower threshold lets a thinner table be accepted, a higher one withdraws the acceptance', () => {
    const thin = small([c('138-86-3', 0.8)], false);
    thin.coverageThreshold = 0.75;
    thin.materials[1] = acceptComposition(thin.materials[1], TODAY, 'A', 0.75).material;
    expect(analyse(thin, packs).composition[0].state).toBe('accepted');
    thin.coverageThreshold = 0.9;
    expect(analyse(thin, packs).composition[0].state).toBe('incomplete');
  });
});
