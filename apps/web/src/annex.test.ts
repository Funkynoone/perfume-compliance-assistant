import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyse, annexStatusLine, emptyProject, type Packs, type Project } from './analysis';
import { autoCreateEntries, makeDictionary } from './autoMatch';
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
  p.materials = autoCreateEntries(p, dict); // nothing typed by hand
  return p;
};

describe('REGRESSION: golden formula, pasted with nothing typed by hand, against the full EU annexes', () => {
  const p = golden();
  const a = analyse(p, packs);
  const iso = a.annex.find((f) => f.annex === 'III' && f.ref === '73')!;

  it('isoeugenol is 0.0604 % against the Annex III cap of 0.02 % (entry 73, "(b) Other products"): FAIL', () => {
    expect(iso.level * 100).toBeCloseTo(0.0604, 4);
    expect(iso.cap).toBeCloseTo(0.0002, 9);
    expect(iso.status).toBe('fail');
    expect(iso.appliedScope).toBe('Other products');
    expect(iso.wording.join(' ')).toContain('(b) 0,02 %');
    expect(iso.matchedCas[0]).toMatchObject({ cas: '97-54-1', via: 'cas', confidence: 1 });
  });
  it('while the IFRA Category 4 check for isoeugenol still passes (0.11 %)', () => {
    const ifra = a.ifra.find((r) => r.id === 'IFRA_STD_048')!;
    expect(ifra.status).toBe('pass');
    expect(ifra.limit).toBeCloseTo(0.0011, 9);
  });
  it('the stricter of EU law and IFRA is visible: the legal limit column shows EU law stricter for isoeugenol', () => {
    const ifra = a.ifra.find((r) => r.id === 'IFRA_STD_048')!;
    expect(ifra.legal?.text).toBe('0.02 % (Annex III 73)');
    expect(ifra.stricter).toBe('eu');
    const methylIonone = a.ifra.find((r) => r.id === 'IFRA_STD_063');
    expect(methylIonone?.legal?.text ?? 'label only').toMatch(/label only|assessor decision|%/);
    const allergen = a.allergens.find((r) => r.inci === 'Isoeugenol')!;
    expect(allergen.legal?.text).toBe('0.02 % (Annex III 73)');
  });
  it('the Results summary line says full, with the entry count and the consolidation date', () => {
    expect(a.annexInfo.full).toBe(true);
    expect(a.annexInfo.text).toBe('Annex check: full, 2388 entries, regulation consolidated on 2026-05-18');
  });
  it('naturals and mixtures without constituents that cannot be checked are listed, not passed; the trade names with a CAS are checked on it', () => {
    for (const n of ['Vetiver oil Haiti', 'Litsea cubeba fruit oil', 'Vertofix (IFF)', 'Elemi resinoid']) expect(a.annexInfo.cannotCheck, n).toContain(n);
    for (const n of ['Romandolide (Firmenich)', 'Applelide (IFF)', 'Pharaone (Givaudan)', 'Ambrostar (Symrise)']) expect(a.annexInfo.cannotCheck, n).not.toContain(n);
  });
  it('only isoeugenol fails; the rest is pass, label-only or an explicit assessor decision', () => {
    expect(a.annex.filter((f) => f.status === 'fail').map((f) => `${f.annex}-${f.ref}`)).toEqual(['III-73']);
    expect(a.annex.some((f) => f.annex === 'II' && f.status === 'fail')).toBe(false); // no prohibited substance in the identified part
  });
  it('golden numbers are unchanged', () => {
    expect(a.totals.concentrateTotal).toBeCloseTo(8.946, 9);
    expect(a.totals.pureTotal).toBeCloseTo(7.464, 9);
    expect(a.roll.byCas.get('54464-57-2')!.level * 100).toBeCloseTo(1.8444, 4);
  });
  it('every document shows the Annex failure and the Annex status line', async () => {
    for (const d of (await buildAll(a, p, packs, '2026-10-18')).filter((x) => x.id !== 'supplier-tracker')) {
      const t = JSON.stringify(d.blocks);
      expect(t, d.id).toMatch(/LIMIT EXCEEDED: Isoeugenol/);
      expect(t, d.id).toMatch(/Annex check: full, 2388 entries, regulation consolidated on 2026-05-18/);
    }
  });
});

describe('partial status', () => {
  it('is "partial" when the pack is flagged incomplete or an annex is empty', () => {
    expect(annexStatusLine(packs.annexes).full).toBe(true);
    expect(annexStatusLine({ ...packs.annexes, complete: false }).text).toMatch(/^Annex check: partial, 2388 entries/);
    const noV = { ...packs.annexes, counts: { ...packs.annexes.counts, V: { entries: 0 } } };
    expect(annexStatusLine(noV).full).toBe(false);
    const fewer = { ...packs.annexes, records: packs.annexes.records.slice(1) };
    expect(annexStatusLine(fewer).full).toBe(false);
  });
});

describe('Annex II in the app flow', () => {
  it('a prohibited substance fails, the assessor justification keeps it visible and clears the fail count', () => {
    const e = packs.annexes.records.find((x) => x.annex === 'II' && x.cas.length && !x.blank && x.cas[0] === '35783-57-4')!;
    const p = emptyProject();
    p.formulaText = `Prohibited thing,1,0.001\nBase,1,9`;
    p.materials = autoCreateEntries(p, dict);
    p.materials[0] = { ...p.materials[0], cas: e.cas[0], identity: { status: 'manual' } };
    const a = analyse(p, packs);
    const f = a.annex.find((x) => x.annex === 'II')!;
    expect(f.status).toBe('fail');
    p.annexJustifications = { [f.key]: 'impurity, supplier CoA 0.1 ppm' };
    const j = analyse(p, packs).annex.find((x) => x.annex === 'II')!;
    expect(j.status).toBe('justified');
    expect(analyse(p, packs).annex.filter((x) => x.status === 'fail')).toEqual([]);
  });
});
