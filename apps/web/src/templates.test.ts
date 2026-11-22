import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { analyse, emptyProject, type Packs } from './analysis';
import { autoCreateEntries, confirmAll, makeDictionary } from './autoMatch';
import { docCpsrA, docCpsrB, docLabelPack } from './report';
import { docCpnp, docPif } from './reportExtra';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const p = emptyProject();
p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
p.materials = confirmAll({ ...p, materials: autoCreateEntries(p, makeDictionary(packs)) });
const a = analyse(p, packs);
const args = [a, p, packs, 'hash', '2026-01-01'] as const;
const text = (d: { blocks: unknown[] }) => JSON.stringify(d.blocks);
const h2 = (d: { blocks: { t: string; text?: string }[] }) => d.blocks.filter((b) => b.t === 'h2').map((b) => b.text);

describe('templates carry the verified wording', () => {
  it('CPSR Part A headings are the Annex I wording, sections 1 to 10', () => {
    const h = h2(docCpsrA(...args) as never);
    expect(h).toContain('1. Quantitative and qualitative composition of the cosmetic product');
    expect(h).toContain('2. Physical/chemical characteristics and stability of the cosmetic product');
    expect(h).toContain('10. Information on the cosmetic product');
  });
  it('CPSR Part B headings are the Annex I wording, sections 1 to 4', () => {
    const h = h2(docCpsrB(...args) as never).filter((x) => /^\d\. /.test(x ?? ''));
    expect(h).toEqual(['1. Assessment conclusion', '2. Labelled warnings and instructions of use', '3. Reasoning', '4. Assessor credentials and approval of Part B']);
  });
  it('CPNP sheet lists Article 13(1)(a) to (h), 13(2), 13(7) and the ethanol rule', () => {
    const t = text(docCpnp(...args) as never);
    for (const x of ['13(1)(a)', '13(1)(b)', '13(1)(c)', '13(1)(d)', '13(1)(e)', '13(1)(f)', '13(1)(g)', '13(1)(h)', '13(2)', '13(7)', 'Rule 1']) expect(t).toContain(x);
    expect(t).toContain('last updated 24 May 2017');
  });
  it('PIF cites Article 11(2)(a) to (e) and 10 years, and no longer cites Article 18', () => {
    const t = text(docPif(...args) as never);
    for (const x of ['11(2)(a)', '11(2)(b)', '11(2)(c)', '11(2)(d)', '11(2)(e)', '10 years', 'Article 8']) expect(t).toContain(x);
    expect(t).not.toContain('Article 18');
  });
  it('label pack checklist follows Article 19(1)(a) to (g) and states the allergen transition dates', () => {
    const t = text(docLabelPack(...args) as never);
    for (const x of ['Name or registered name and address of the Responsible Person', 'List of ingredients, preceded by the term', 'Article 19(1)(g)', '31 July 2026', '31 July 2028', 'BWBR0029746']) expect(t).toContain(x);
  });
});
