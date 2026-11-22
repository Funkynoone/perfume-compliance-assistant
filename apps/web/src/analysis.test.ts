import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newMaterial } from '@pc/engine';
import { analyse, emptyProject, type Packs } from './analysis';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};

describe('analyse() with the golden formula and the real packs', () => {
  const p = emptyProject();
  p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
  const cas: Record<string, string> = {
    'Iso E Super (IFF)': '54464-57-2', 'Hedione HC': '24851-98-7', 'Hedione (Firmenich)': '24851-98-7', Linalool: '78-70-6',
    'Helional (IFF)': '1205-17-0', 'Cashmeran (IFF)': '33704-61-9', Coumarin: '91-64-5', 'Isoraldeine 95': '127-51-5',
    Isoeugenol: '97-54-1', 'Hexyl salicylate': '6259-76-3', Geraniol: '106-24-1', 'Total damascenone': '23696-85-7',
  };
  p.materials = Object.entries(cas).map(([n, c]) => newMaterial(n, 'single', { cas: c }));
  const a = analyse(p, packs);

  it('matches the engine golden numbers through the full pack', () => {
    expect(a.totals.concentrateTotal).toBeCloseTo(8.946, 9);
    const ifra = (id: string) => a.ifra.find((r) => r.id === `IFRA_STD_${id}`)!;
    expect(ifra('048').utilisation! * 100).toBeCloseTo(54.9, 1);
    expect(ifra('068').utilisation! * 100).toBeCloseTo(9.2, 1);
    expect(ifra('077').utilisation! * 100).toBeCloseTo(7.8, 1); // full 16-CAS group, same total
    expect(a.ifra.some((r) => r.status === 'fail')).toBe(false);
  });
  it('flags isoeugenol on the cosmetics cap, and unmatched lines as not checked', () => {
    expect(a.annex.filter((f) => f.status === 'fail').map((f) => `${f.annex}-${f.ref}`)).toEqual(['III-73']);
    expect(a.unmatched.length).toBe(51 - 12);
    expect(a.notChecked).toContain('Ambroxan');
    expect(a.allergensAreMinimums).toBe(true);
  });
  it('declares allergens by entry', () => {
    const names = a.allergens.filter((r) => r.declare).map((r) => r.inci);
    expect(names).toEqual(expect.arrayContaining(['Linalool', 'Geraniol', 'Coumarin', 'Isoeugenol', 'Rose Ketones']));
  });
});
