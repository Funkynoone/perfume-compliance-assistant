import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newMaterial, type FinishedProduct } from '@pc/engine';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { inputHash } from './report';
import { buildAll } from './reports';
import { decisionPoints } from './review';
import { partASections } from './productStatus';
import { stageSummary } from './stages';
import { importProject } from './store';
import { microDraft } from './productStrings';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const base = (): Project => {
  const p = emptyProject();
  p.name = 'Product records';
  p.formulaText = 'Linalool,1,10\nIsoeugenol,1,0.03';
  p.materials = [newMaterial('Linalool', 'single', { cas: '78-70-6' }), newMaterial('Isoeugenol', 'single', { cas: '97-54-1' })];
  return p;
};
const withProduct = (p: Project, patch: Partial<FinishedProduct>): Project => ({ ...p, product: { ...p.product, ...patch } });

describe('the input hash and the product records (Prompt 13 step 3)', () => {
  const p = base();
  it('a project without product data keeps the hash it had before the records existed', async () => {
    const old = { ...p, product: undefined } as unknown as Project;
    expect(await inputHash(p, packs)).toBe(await inputHash(old, packs));
  });
  const hashed: [string, Partial<FinishedProduct>][] = [
    ['ingredients', { ingredients: [{ id: '1', name: 'Water', kind: 'water', func: 'solvent', percent: 5 }] }],
    ['ethanolPercent', { ethanolPercent: 80 }],
    ['specs', { specs: [{ id: '1', parameter: 'Density', limit: '0.8', method: 'EN', result: '0.81', date: '2026-10-01' }] }],
    ['stability', { stability: { ...p.product.stability, conditions: '40 C' } }],
    ['micro', { micro: { ...p.product.micro, category: 'low-risk' } }],
    ['packaging', { packaging: [{ id: '1', component: 'Bottle', material: 'glass', supplier: 's', declarationNote: 'd', migration: 'm', lightProtection: 'no' }] }],
    ['unavoidable', { unavoidable: { 'II-1': { evidence: 'e', alara: 'a' } } }],
    ['use', { use: { ...p.product.use, intended: 'fine fragrance' } }],
    ['matrix', { matrix: { '78-70-6': { e1: { state: 'data', source: 's' } } } }],
    ['notRelevant', { notRelevant: { A3: 'because' } }],
    ['other', { other: { animalTesting: 'none-known' } }],
  ];
  for (const [name, patch] of hashed) {
    it(`a change in ${name} changes the hash, so issued reports turn outdated`, async () => {
      expect(await inputHash(withProduct(p, patch), packs)).not.toBe(await inputHash(p, packs));
    });
  }
  it('a change in a material specification or function changes the hash', async () => {
    const q = { ...p, materials: p.materials.map((m, i) => (i === 0 ? { ...m, func: 'fragrance', spec: { purityText: '98 %' } } : m)) };
    expect(await inputHash(q, packs)).not.toBe(await inputHash(p, packs));
  });
  it('the undesirable effects log and the free notes never change the hash', async () => {
    const q = withProduct(p, { notes: 'a note', effects: { entries: [{ id: '1', date: '2026-10-01', description: 'rash', causality: 'likely', serious: false, addedOn: '2026-10-02' }], firstSaleDate: '2026-09-01' } });
    expect(await inputHash(q, packs)).toBe(await inputHash(p, packs));
  });
});

describe('Part A sections from the records', () => {
  it('every section is missing for a project with no records, and none is justified', () => {
    const p = base();
    const s = partASections(p, analyse(p, packs));
    expect(s).toHaveLength(10);
    expect(s.find((x) => x.id === 'A3')!.state).toBe('missing');
    expect(s.filter((x) => x.state === 'justified')).toHaveLength(0);
  });
  it('a justification turns a missing section into "not relevant, justified" and makes the stage JUSTIFIED', () => {
    const p = withProduct(base(), { notRelevant: { A3: 'ethanol above 20 % w/w' } });
    const a = analyse(p, packs);
    expect(partASections(p, a).find((x) => x.id === 'A3')).toMatchObject({ state: 'justified', justification: 'ethanol above 20 % w/w' });
    expect(stageSummary(p, a, packs).states.A3.status).toBe('justified');
  });
  it('a complete microbiology record makes A3 done; a section is never done by itself', () => {
    const p = withProduct(base(), { ethanolPercent: 80, micro: { category: 'low-risk', justification: 'ethanol 80 % w/w', finishedProductResults: [] } });
    const a = analyse(p, packs);
    expect(stageSummary(p, a, packs).states.A3.status).toBe('done');
    expect(stageSummary(p, a, packs).states.A2.status).toBe('missing');
  });
  it('composition: a total that is not 100 % keeps A1 in progress with the reason', () => {
    const p = withProduct(base(), { ingredients: [{ id: '1', name: 'Ethanol', kind: 'ethanol', func: 'solvent', percent: 50 }], ethanolPercent: 50 });
    const st = stageSummary(p, analyse(p, packs), packs).states.A1;
    expect(st.status).toBe('in-progress');
    expect(st.detail).toMatch(/not 100 %/);
  });
});

describe('documents and the review carry the records', () => {
  const p = withProduct(base(), {
    ethanolPercent: 80,
    micro: { category: 'low-risk', justification: 'DRAFT-JUSTIFICATION-TEXT', finishedProductResults: [] },
    notRelevant: { A5: 'NOT-RELEVANT-REASON' },
    other: { animalTesting: 'none-known', animalConfirmedOn: '2026-10-22' },
    effects: { entries: [{ id: '1', date: '2026-10-01', description: 'rash', causality: 'likely', serious: false, addedOn: '2026-10-25' }] },
  });
  const q: Project = { ...p, snapshot: { hash: 'x', date: '2026-10-20', assessor: 'A' } };
  const a = analyse(q, packs);
  it('Part A shows the section status, the microbiology record, the matrix legend and the effects banner; the CPNP sheet reuses the ethanol value', async () => {
    const docs = await buildAll(a, q, packs, '2026-10-26');
    const partA = JSON.stringify(docs.find((d) => d.id === 'cpsr-a')!.blocks);
    expect(partA).toMatch(/DRAFT-JUSTIFICATION-TEXT/);
    expect(partA).toMatch(/Section status: NOT RELEVANT, JUSTIFIED/);
    expect(partA).toMatch(/Section status: MISSING/);
    expect(partA).toMatch(/acute toxicity via relevant routes of exposure/);
    expect(partA).toMatch(/NEW UNDESIRABLE EFFECT SINCE THE REVIEW/);
    expect(JSON.stringify(docs.find((d) => d.id === 'cpnp')!.blocks)).toMatch(/80 % w\/w, as recorded in tab 4b/);
    expect(JSON.stringify(docs.find((d) => d.id === 'pif')!.blocks)).toMatch(/none known, from supplier declarations/);
  });
  it('Part B repeats the justification with a validation box; missing sections are in the unresolved list of every document', async () => {
    const docs = await buildAll(a, q, packs, '2026-10-26');
    const partB = JSON.stringify(docs.find((d) => d.id === 'cpsr-b')!.blocks);
    expect(partB).toMatch(/NOT-RELEVANT-REASON/);
    expect(partB).toMatch(/\[ \] validated/);
    for (const d of docs.filter((x) => x.id === 'cpsr-a' || x.id === 'cpsr-b')) expect(JSON.stringify(d.blocks), d.id).toMatch(/PART A SECTION MISSING: 2\./);
  });
  it('the review has dynamic points for the microbiology rationale and for a justified section', () => {
    const dps = decisionPoints(a, q, packs);
    expect(dps.find((d) => d.id === 'judgement:micro')!.detail).toMatch(/DRAFT-JUSTIFICATION-TEXT/);
    expect(dps.find((d) => d.id === 'justify:A5')!.detail).toMatch(/NOT-RELEVANT-REASON/);
    expect(dps.find((d) => d.id === 'judgement:stability')).toBeDefined();
  });
});

describe('earlier projects and the draft text', () => {
  it('a project file from before the records loads with an empty product record', () => {
    const text = JSON.stringify({ format: 'perfume-compliance-project', version: 1, project: { name: 'Old', formulaText: 'Linalool,1,10' } });
    const q = importProject(text);
    expect(q.product.ingredients).toEqual([]);
    expect(q.product.stability.checkpoints).toEqual([]);
  });
  it('the draft justification exists only above 20 % ethanol and cites Decision 3.3.2 (1) and the Notes of Guidance p.148, without quoting a standard', () => {
    expect(microDraft(20, [])).toBeUndefined();
    expect(microDraft(undefined, [])).toBeUndefined();
    const d = microDraft(80, ['Cassis base'])!;
    expect(d).toMatch(/80 % w\/w/);
    expect(d).toMatch(/3\.3\.2 \(1\)/);
    expect(d).toMatch(/p\.148/);
    expect(d).toMatch(/Cassis base/);
    expect(d).toMatch(/for the safety assessor to validate in Part B/);
  });
});

describe('Part B follows Decision 2013/674/EU section 4 (Prompt 13 step 4)', () => {
  const p = base();
  const a = analyse(p, packs);
  it('lists the three conclusion options and the legal framework, and leaves the conclusion and the credentials empty', async () => {
    const docs = await buildAll(a, p, packs, '2026-10-26');
    const b = docs.find((d) => d.id === 'cpsr-b')!.blocks;
    const text = JSON.stringify(b);
    expect(b.find((x) => x.t === 'check' && x.items.join() === 'safe,safe with restrictions,not safe')).toBeDefined();
    expect(text).toMatch(/Regulation (\(EC\) No 1223\/2009 on cosmetic products, Article 3|\(EC\) No 1223\/2009 on cosmetic products)/);
    const concl = b.findIndex((x) => x.t === 'h2' && x.text.startsWith('1. Assessment conclusion'));
    expect(b.slice(concl, concl + 8).filter((x) => x.t === 'fill').length).toBe(1);
    expect(b.find((x) => x.t === 'fields')).toMatchObject({ labels: expect.arrayContaining(['Name of the safety assessor', 'Address', 'Date', 'Signature']) });
    expect(text).toMatch(/proof that a Member State recognises the course as equivalent/);
  });
  it('the reasoning has 4.3.1, 4.3.2 and the re-assessment triggers, with a line for the supplier safety assessment of a fragrance compound', async () => {
    const q = { ...p, materials: [...p.materials, newMaterial('Vertofix', 'mixture')], formulaText: `${p.formulaText}\nVertofix,1,1` };
    const text = JSON.stringify((await buildAll(analyse(q, packs), q, packs, '2026-10-26')).find((d) => d.id === 'cpsr-b')!.blocks);
    expect(text).toMatch(/3\.6 Safety evaluation of the substances and mixtures \(Decision 4\.3\.1\)/);
    expect(text).toMatch(/3\.7 Safety evaluation of the cosmetic product \(Decision 4\.3\.2\)/);
    expect(text).toMatch(/Supplier safety assessment of the compound/);
    expect(text).toMatch(/Vertofix/);
    expect(text).toMatch(/Change in the legal requirements/);
    expect(text).toMatch(/rising trend/);
    expect(text).toMatch(/Conditions of use: changed since the assessment/);
  });
  it('the re-assessment triggers are a review decision point on the reasoning stage', () => {
    const dp = decisionPoints(a, p, packs).find((d) => d.id === 'reassess:triggers')!;
    expect(dp.detail).toMatch(/rising trend|undesirable effects/);
  });
});
