import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { captureSds } from '@pc/engine';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { autoCreateEntries, confirmAll, makeDictionary } from './autoMatch';
import { alerts, docCpsrA } from './report';
import { docCpnp, docSupplierTracker } from './reportExtra';
import { decisionPoints } from './review';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const dict = makeDictionary(packs);
const TODAY = '2026-10-18';
const golden = (): Project => {
  const p = emptyProject();
  p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
  p.materials = confirmAll({ ...p, materials: autoCreateEntries(p, dict) });
  return p;
};

describe('unverified CAS everywhere', () => {
  it('every CAS the dictionary supplied is unverified, so every identified material is a warning and none is ready', () => {
    const p = golden();
    const a = analyse(p, packs);
    expect(p.materials.some((m) => m.verification)).toBe(false);
    expect(a.unverifiedMaterials.length).toBeGreaterThan(30);
    expect(a.readiness.ready).toBe(false);
    expect(a.readiness.blockers.length).toBe(a.formulaMaterials.length);
    expect(a.ifra.every((r) => r.unverified)).toBe(true);
    expect(a.allergens.filter((r) => r.level > 0).every((r) => r.unverified)).toBe(true);
  });
  it('documents carry the warning and mark each CAS as UNVERIFIED', () => {
    const p = golden();
    const a = analyse(p, packs);
    const txt = JSON.stringify(alerts(a)) + JSON.stringify(docCpsrA(a, p, packs, 'h', TODAY).blocks) + JSON.stringify(docCpnp(a, p, packs, 'h', TODAY).blocks) + JSON.stringify(docSupplierTracker(a, p, packs, 'h', TODAY).blocks);
    expect(txt).toContain('CAS UNVERIFIED');
    expect(txt).toContain('(UNVERIFIED)');
    expect(txt).toContain('UNVERIFIED CAS');
    expect(txt).toContain('not requested');
  });
  it('recording one SDS clears the flag for that material only, and the review text says where it came from', () => {
    const p = golden();
    const lin = p.materials.find((m) => m.cas === '78-70-6')!;
    const before = analyse(p, packs);
    const r = captureSds(lin, { document: 'Acme SDS rev. 2, section 3', date: '2026-09-30', cas: '78-70-6', composition: [] }, TODAY);
    expect(r.errors).toEqual([]);
    p.materials = p.materials.map((m) => (m.id === lin.id ? r.material : m));
    const a = analyse(p, packs);
    expect(a.unverifiedMaterials.length).toBe(before.unverifiedMaterials.length - 1);
    expect(a.unverifiedMaterials).not.toContain(lin.name);
    expect(a.readiness.blockers.map((b) => b.name)).not.toContain(lin.name);
    const text = JSON.stringify(decisionPoints(a, p, packs));
    expect(text).toContain('VERIFIED from Acme SDS rev. 2, section 3, dated 2026-09-30');
    expect(text).toContain('UNVERIFIED: not read from a supplier document');
  });
  it('a documented exception lets a material through; the formula is ready only when every material is verified or excepted', () => {
    const p = golden();
    const withCas = (m: (typeof p.materials)[number]) => m.type === 'single' && !!m.cas;
    p.materials = p.materials.map((m) => (withCas(m) ? captureSds(m, { document: 'Acme SDS', date: '2026-01-01', cas: m.cas!, composition: [] }, TODAY).material : m));
    let a = analyse(p, packs);
    const left = p.materials.filter((m) => !withCas(m));
    expect(left.length).toBeGreaterThan(0);
    expect(a.readiness.ready).toBe(false);
    expect(a.readiness.blockers.map((b) => b.name).sort()).toEqual(left.filter((m) => a.formulaMaterials.includes(m)).map((m) => m.name).sort());
    p.materials = p.materials.map((m) => (withCas(m) ? m : { ...m, readyException: { reason: 'Supplier closed; SDS requested twice', date: TODAY, by: 'Assessor' } }));
    a = analyse(p, packs);
    expect(a.readiness.ready).toBe(true);
    expect(a.readiness.excepted.length).toBe(left.filter((m) => a.formulaMaterials.some((f) => f.id === m.id)).length);
    expect(JSON.stringify(decisionPoints(a, p, packs))).toContain('unverified identity accepted by exception');
  });
});
