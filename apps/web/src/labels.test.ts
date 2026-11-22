import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyse, emptyProject, type Packs } from './analysis';
import { autoCreateEntries, makeDictionary } from './autoMatch';
import { annexPrecautions } from './labelPack';
import { INGREDIENT_TERMS, LABEL_ITEMS, LABEL_LINES, LANGUAGE_RULE, NL_CHECK, STANDARD_PRECAUTIONS, nlStatus } from './labelStrings';
import { docCpsrB, docLabelPack } from './report';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  annexesNl: read('../../../packages/datapacks/out/eu-annexes-nl.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const p = emptyProject();
p.name = 'Golden formula';
p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
p.materials = autoCreateEntries(p, makeDictionary(packs));
const a = analyse(p, packs);
const label = docLabelPack(a, p, packs, 'h', '2026-10-19');
type B = { t: string; head?: string[]; rows?: string[][] };
const tables = (d: { blocks: B[] }) => d.blocks.filter((b) => b.t === 'table' && b.head?.includes('Nederlands')) as { head: string[]; rows: string[][] }[];

describe('every Dutch string is marked until a person confirms it', () => {
  it('no Dutch string in the resource file is confirmed yet, and each has a source kind', () => {
    for (const s of [...LABEL_ITEMS, ...LABEL_LINES, ...STANDARD_PRECAUTIONS]) {
      expect(s.nl.length, s.id).toBeGreaterThan(3);
      expect(s.confirmed, s.id).toBeUndefined();
      expect(nlStatus(s), s.id).toContain(NL_CHECK);
    }
    expect(nlStatus({ kind: 'own', confirmed: { by: 'Native speaker', date: '2026-11-01' } })).toMatch(/^Confirmed by Native speaker on 2026-11-01/);
  });
  it('every row of every bilingual table in the label pack and Part B carries the "to be checked" status', () => {
    for (const d of [label, docCpsrB(a, p, packs, 'h', '2026-10-19')]) {
      const ts = tables(d);
      expect(ts.length, d.id).toBeGreaterThan(0);
      for (const t of ts) {
        const iStatus = t.head.indexOf('Dutch status');
        for (const r of t.rows) expect(r[iStatus], `${d.id}: ${r[0].slice(0, 40)}`).toContain('to be checked by a native speaker and the NVWA position');
      }
      expect(JSON.stringify(d.blocks), d.id).toContain(NL_CHECK);
    }
  });
});

describe('the language rule for the Dutch market', () => {
  it('requires Dutch for (b), (c), (d), (f) and paragraphs 2 to 4, and cites the provisions', () => {
    expect(LANGUAGE_RULE.filter((r) => r.dutch === 'required').map((r) => r.item.slice(0, 3))).toEqual(['(b)', '(c)', '(d)', '(f)', 'Par']);
    expect(LANGUAGE_RULE.filter((r) => r.dutch === 'no language rule').map((r) => r.item.slice(0, 3))).toEqual(['(a)', '(e)']);
    const t = JSON.stringify(label.blocks);
    for (const x of ['Article 19(5)', 'BWBR0029746', 'Article 3(2)', 'in ieder geval gesteld in de Nederlandse taal', 'An English-only label is therefore not enough', 'NVWA']) expect(t).toContain(x);
  });
});

describe('Dutch wording taken from official texts matches those texts', () => {
  const art19 = '../../../data-raw/eurlex/art19-nl.txt';
  it.skipIf(!existsSync(new URL(art19, import.meta.url)))('the Article 19 extracts are in the official Dutch text', () => {
    const nl = readFileSync(new URL(art19, import.meta.url), 'utf8').replace(/\s+/g, ' ').toLowerCase();
    for (const frag of ['bij voorkeur te gebruiken vóór eind', 'de bijzondere voorzorgen in verband met het gebruik, en ten minste die welke zijn aangegeven in de bijlagen iii tot en met vi', 'de functie van het cosmetische product, behalve wanneer deze blijkt uit de aanbiedingsvorm ervan', 'de nominale inhoud op het tijdstip van verpakking, aangegeven in gewicht of volume', 'de term „ingredients”', 'de termen „parfum” of „aroma”', 'in willekeurige volgorde']) expect(nl, frag).toContain(frag);
    for (const id of ['b', 'd', 'e', 'f']) expect(nl, id).toContain(LABEL_ITEMS.find((i) => i.id === id)!.nl.toLowerCase());
  });
  const clp = '../../../data-raw/eurlex/clp-20260701-nl.txt';
  it.skipIf(!existsSync(new URL(clp, import.meta.url)))('the P102 and P210 lines are the CLP Annex IV wording', () => {
    const nl = readFileSync(new URL(clp, import.meta.url), 'utf8');
    expect(nl).toContain(STANDARD_PRECAUTIONS.find((s) => s.id === 'children')!.nl);
    expect(nl).toContain(STANDARD_PRECAUTIONS.find((s) => s.id === 'flammable-p210')!.nl);
  });
});

describe('precautions come from the Annex columns, not from memory', () => {
  const rows = annexPrecautions(a, packs);
  it('hexyl salicylate (Annex III entry 380) is a condition in column "Other" with its exception, in English and in the official Dutch text; it is not claimed as label wording', () => {
    const r = rows.find((x) => x.basis.includes('entry 380'))!;
    expect(r.en).toContain('with the exception of (d)');
    expect(r.nl).toMatch(/behalve d\)/);
    expect(r.basis).toMatch(/not label wording/);
    expect(r.nlLoaded).toBe(true);
  });
  it('allergen entries (list in the ingredients) are not listed as precautions, and the golden formula has no Annex wording-column text', () => {
    expect(rows.some((x) => /presence of the substance/i.test(x.en))).toBe(false);
    expect(rows.some((x) => x.basis.includes('label wording under Article 19(1)(d)'))).toBe(false);
  });
  it('an entry with real wording (Annex III entry 4, ammonia) is listed as label wording with its Dutch text', () => {
    const fake = { ...a, annex: [{ ...a.annex[0], annex: 'III' as const, ref: '4', key: 'III-4', names: ['Ammonia'] }] };
    const r = annexPrecautions(fake, packs);
    expect(r[0].basis).toContain('label wording under Article 19(1)(d)');
    expect(r[0].en).toContain('Contains ammonia');
    expect(r[0].nl).toMatch(/ammoniak/i);
  });
});

describe('ingredient list rules', () => {
  it('uses the Regulation terms, INCI names, Parfum and not Fragrance, and cites each rule', () => {
    const t = JSON.stringify(label.blocks);
    expect(t).toContain('Ingredients: ALCOHOL DENAT.');
    expect(t).toContain(`${INGREDIENT_TERMS.perfume.toUpperCase()}, `);
    expect(t).toContain('is not a term of the Regulation');
    for (const x of ['Article 19(1)(g)', 'Article 19(6)', 'descending weight', 'below 1 %', '(nano)', 'OPEN POINT']) expect(t).toContain(x);
    expect(t).not.toMatch(/FRAGRANCE,/);
  });
  it('flammability: cites CLP Article 1(5)(c), Article 38, Cosmetics Europe IV.b and Directive 75/324/EEC Article 2', () => {
    const t = JSON.stringify(label.blocks);
    for (const x of ['Article 1(5)(c)', 'Article 38', 'recommended but not regulated', '75/324/EEC Article 2', 'P210']) expect(t).toContain(x);
  });
});
