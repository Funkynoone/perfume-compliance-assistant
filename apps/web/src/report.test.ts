import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { newMaterial } from '@pc/engine';
import { analyse, emptyProject, type Packs } from './analysis';
import { inputHash } from './report';
import { buildAll } from './reports';
import { toDocxBuffer, toHtml } from './writers';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const p = emptyProject();
p.name = 'Test <Fragrance>';
p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
p.materials = [['Isoeugenol', '97-54-1'], ['Linalool', '78-70-6'], ['Hexyl salicylate', '6259-76-3'], ['Iso E Super (IFF)', '54464-57-2']].map(([n, c]) => newMaterial(n, 'single', { cas: c }));
const a = analyse(p, packs);

describe('documents', () => {
  it('builds four drafts with header, footer and no conclusion', async () => {
    const docs = await buildAll(a, p, packs, '2026-10-18');
    expect(docs.map((d) => d.id)).toEqual(['cpsr-a', 'cpsr-b', 'ifra-summary', 'label-pack', 'pif', 'cpnp', 'supplier-tracker', 'review-record', 'stages-checklist']);
    for (const d of docs) {
      expect(d.header).toMatch(/DRAFT, not valid until reviewed and signed/);
      expect(d.footer).toMatch(/IFRA 51/);
      expect(d.footer).toMatch(/Input hash [0-9a-f]{16}/);
    }
    const b = docs[1];
    const concl = b.blocks.findIndex((x) => x.t === 'h2' && x.text.startsWith('1. Assessment conclusion'));
    expect(b.blocks[concl + 1]).toMatchObject({ t: 'refs', stage: 'B1' });
    expect(b.blocks[concl + 5]).toMatchObject({ t: 'fill' }); // the conclusion box stays empty, after the legal framework line and the three options
  });
  it('shows the isoeugenol exceedance and the not-checked list in every document', async () => {
    for (const d of (await buildAll(a, p, packs, '2026-10-18')).filter((x) => x.id !== 'supplier-tracker')) {
      const text = JSON.stringify(d.blocks);
      expect(text, d.id).toMatch(/LIMIT EXCEEDED: Isoeugenol/);
      expect(text, d.id).toMatch(/NOT CHECKED/);
    }
  });
  it('label pack lists allergens and the hexyl salicylate under-3 warning', async () => {
    const lp = (await buildAll(a, p, packs, '2026-10-18'))[3];
    const t = JSON.stringify(lp.blocks);
    expect(t).toMatch(/ALCOHOL DENAT\., \[denaturant/);
    expect(t).toMatch(/LINALOOL/);
    expect(t).toMatch(/children under 3/);
  });
  it('hash is deterministic and changes with the formula', async () => {
    const h1 = await inputHash(p, packs);
    expect(await inputHash(p, packs)).toBe(h1);
    expect(await inputHash({ ...p, formulaText: p.formulaText + '\nX,1,0.1' }, packs)).not.toBe(h1);
  });
  it('writes a valid docx containing the DRAFT header, and escapes HTML', async () => {
    const [d] = await buildAll(a, p, packs, '2026-10-18');
    const zip = await JSZip.loadAsync(await toDocxBuffer(d));
    const header = Object.keys(zip.files).find((f) => f.startsWith('word/header'))!;
    expect(await zip.file(header)!.async('string')).toContain('DRAFT');
    expect(await zip.file('word/document.xml')!.async('string')).toContain('Cosmetic Product Safety Report');
    expect(toHtml(d)).toContain('Test &lt;Fragrance&gt;');
  });
  it('PIF and CPNP carry no signed statements and flag unchecked CMR', async () => {
    const docs = await buildAll(a, p, packs, '2026-10-18');
    const by = (id: string) => JSON.stringify(docs.find((d) => d.id === id)!.blocks);
    expect(by('pif')).toMatch(/Responsible Person to confirm/);
    expect(by('pif')).toMatch(/ISO 22716/);
    expect(by('cpnp')).toMatch(/NOT CHECKED by the software/);
    expect(by('cpnp')).toMatch(/Nothing is submitted/);
  });
  it('tracker counts gaps per material and marks composition n/a for singles', async () => {
    const docs = await buildAll(a, p, packs, '2026-10-18');
    const tb = docs.find((d) => d.id === 'supplier-tracker')!.blocks.find((b) => b.t === 'table' && b.head.includes('Gaps')) as { t: 'table'; head: string[]; rows: string[][] };
    const row = tb.rows.find((r) => r[0] === 'Linalool')!;
    const comp = tb.head.indexOf('Composition (constituents with CAS and %)');
    expect(row[comp]).toBe('n/a');
    expect(row[row.length - 1]).toBe('4');
  });
});
