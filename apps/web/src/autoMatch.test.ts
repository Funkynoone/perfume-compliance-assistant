import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { applyCasColumn, autoCreateEntries, confirmAll, makeDictionary, rematchUnresolved } from './autoMatch';
import { buildAll } from './reports';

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
  p.materials = autoCreateEntries(p, dict); // exactly what pasting the formula does: no CAS typed by hand
  return p;
};

describe('golden formula pasted with nothing typed by hand', () => {
  const p = golden();
  const a = analyse(p, packs);
  const status = (s: string) => p.materials.filter((m) => m.identity?.status === s).length;

  it('golden numbers are unchanged', () => {
    expect(a.lines).toHaveLength(51);
    expect(a.totals.concentrateTotal).toBeCloseTo(8.946, 9);
    expect(a.totals.pureTotal).toBeCloseTo(7.464, 9);
    expect(a.roll.byCas.get('54464-57-2')!.level * 100).toBeCloseTo(1.8444, 4);
    expect(a.roll.byCas.get('24851-98-7')!.level * 100).toBeCloseTo(2.0121, 4); // Hedione HC + Hedione (Firmenich) merged
  });
  it('every line is either identified or listed with a reason, none dropped; lines with different names keep separate entries even with one CAS', () => {
    expect(p.materials).toHaveLength(51);
    expect(p.materials.every((m) => m.identity)).toBe(true);
    expect(p.materials.filter((m) => m.identity!.status === 'no-match').every((m) => m.identity!.reason)).toBe(true);
    expect(status('auto-matched') + status('needs-pick') + status('no-match')).toBe(51);
    expect({ auto: status('auto-matched'), pick: status('needs-pick'), none: status('no-match') }).toEqual({ auto: 51, pick: 0, none: 0 });
    expect(p.materials.filter((m) => m.cas === '24851-98-7').map((m) => m.name).sort()).toEqual(['Hedione (Firmenich)', 'Hedione HC']);
  });
  it('isoeugenol fails the EU Annex III cap at 0.0604 % but passes IFRA 0.11 %, on first run', () => {
    const cos = a.annex.find((f) => f.annex === 'III' && f.ref === '73')!;
    expect(cos.level * 100).toBeCloseTo(0.0604, 4);
    expect(cos.status).toBe('fail');
    const ifra = a.ifra.find((r) => r.id === 'IFRA_STD_048')!;
    expect(ifra.status).toBe('pass');
    expect(ifra.utilisation! * 100).toBeCloseTo(54.9, 1);
  });
  it('everything resting on an auto-match is labelled provisional', () => {
    expect(a.unconfirmedMaterials.length).toBeGreaterThan(30);
    expect(a.annex.find((f) => f.annex === 'III' && f.ref === '73')!.provisional).toBe(true);
    expect(a.ifra.find((r) => r.id === 'IFRA_STD_048')!.provisional).toBe(true);
    expect(a.allergens.filter((r) => r.declare).every((r) => r.provisional)).toBe(true);
  });
  it('naturals and the base are "constituents unknown", the allergen result is marked incomplete', () => {
    expect(a.constituentsUnknown.sort()).toEqual(['Cassis base 345B', 'Coriander seed oil', 'Elemi resinoid', 'Litsea cubeba fruit oil', 'Vertofix (IFF)', 'Vetiver oil Haiti']);
    expect(a.allergensAreMinimums).toBe(true);
  });
  it('the eight former trade-name gaps now have a CAS but are not confirmed and not verified; only the naturals without a CAS are "not checked"', () => {
    for (const n of ['Romandolide (Firmenich)', 'Applelide (IFF)', 'Clearwood (Firmenich)', 'Pharaone (Givaudan)', 'Ambrostar (Symrise)', 'Pamplefleur (IFF)', 'Stemone (Givaudan)', 'Jasmolactone']) {
      expect(a.notChecked, n).not.toContain(n);
      expect(a.unconfirmedMaterials, n).toContain(n);
      expect(a.unverifiedMaterials, n).toContain(n);
    }
    expect(a.notChecked).toEqual([]);
  });
  it('every generated document carries the provisional identity warning', async () => {
    for (const d of (await buildAll(a, p, packs, '2026-10-18')).filter((x) => x.id !== 'supplier-tracker')) {
      expect(JSON.stringify(d.blocks), d.id).toMatch(/PROVISIONAL IDENTITY: \d+ material\(s\) were matched automatically/);
    }
  });
});

describe('confirming and editing', () => {
  it('confirm all clears the provisional flags on resolved materials; no pick is left, and the CAS stays unverified', () => {
    const p = golden();
    p.materials = confirmAll(p);
    const a = analyse(p, packs);
    expect(a.unconfirmedMaterials).toEqual([]);
    expect(a.annex.find((f) => f.annex === 'III' && f.ref === '73')!.provisional).toBe(false);
    expect(p.materials.filter((m) => m.identity?.status === 'needs-pick')).toHaveLength(0);
    expect(a.unverifiedMaterials).toHaveLength(46); // confirming is not verifying
  });
  it('a pasted CAS column fills missing CAS and re-runs the checks; invalid numbers are rejected', () => {
    const p = emptyProject();
    p.formulaText = 'Mystery A,1,1\nIsoeugenol,1,0.036\nMystery B,1,1';
    p.materials = autoCreateEntries(p, dict);
    expect(analyse(p, packs).notChecked).toEqual(expect.arrayContaining(['Mystery A', 'Mystery B']));
    const r = applyCasColumn(p, '78-70-6\n\n78-70-7');
    expect(r.applied).toBe(1);
    expect(r.errors.join()).toMatch(/Row 3.*not a valid CAS/);
    p.materials = r.materials;
    const a = analyse(p, packs);
    expect(a.notChecked).toEqual(['Mystery B']);
    expect(a.roll.byCas.has('78-70-6')).toBe(true);
    expect(p.materials.find((m) => m.name === 'Mystery A')!.identity!.status).toBe('manual');
  });
  it('retrying the dictionary leaves hand-confirmed materials alone', () => {
    const p = golden();
    const before = p.materials.map((m) => m.identity?.status);
    expect(rematchUnresolved(p, dict).map((m) => m.identity?.status)).toEqual(before);
  });
});
