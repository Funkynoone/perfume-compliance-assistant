import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { autoCreateEntries, makeDictionary } from './autoMatch';
import { DEFAULT_TEMPLATE, parseTemplate, templateToJson } from './docTemplate';
import { buildAll } from './reports';
import { OPEN_POINTS } from './openPoints';
import { toDocxBuffer, toHtml } from './writers';
import type { DocModel } from './report';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
  ncs: read('../../../packages/datapacks/out/ifra-ncs.json'),
};
const p: Project = emptyProject();
p.name = 'Golden formula';
p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
p.materials = autoCreateEntries(p, makeDictionary(packs));
const a = analyse(p, packs);
const docs: Promise<DocModel[]> = buildAll(a, p, packs, '2026-10-18');
const metaRows = (d: DocModel) => (d.blocks.find((b) => b.t === 'table') as { rows: string[][] }).rows;

describe('every document opens the same way', () => {
  it('has the DRAFT mark, formula version, three data pack versions, the date and the unresolved list before anything else', async () => {
    const all = await docs;
    expect(all).toHaveLength(9);
    for (const d of all) {
      const rows = metaRows(d);
      const get = (k: string) => rows.find((r) => r[0] === k)?.[1] ?? '';
      expect(get('Status'), d.id).toMatch(/^DRAFT/);
      expect(get('Formula version'), d.id).toMatch(/Formula version/);
      expect(get('IFRA data'), d.id).toMatch(/51st Amendment/);
      expect(get('Allergen data'), d.id).toMatch(/2023\/1545/);
      expect(get('EU Annexes II to VI'), d.id).toMatch(/consolidated 2026-05-18/);
      expect(get('Generated'), d.id).toBe('2026-10-18');
      const iUnres = d.blocks.findIndex((b) => b.t === 'h2' && b.text.startsWith('Unresolved items'));
      const firstBodyH2 = d.blocks.findIndex((b, i) => i > iUnres && b.t === 'h2' && !/^(Findings|Contents)/.test(b.text));
      expect(iUnres, d.id).toBeGreaterThan(0);
      expect(iUnres, d.id).toBeLessThan(firstBodyH2 === -1 ? 99 : firstBodyH2);
      expect(d.blocks[iUnres + 2].t, d.id).toBe('list');
      expect(d.blocks.some((b) => b.t === 'toc'), d.id).toBe(true);
    }
  });
  it('lists every open point once, with the standing points last, and never says "see above"', async () => {
    for (const d of await docs) {
      const list = d.blocks.find((b) => b.t === 'list') as { items: string[] };
      expect(new Set(list.items).size, d.id).toBe(list.items.length);
      expect(list.items.slice(-OPEN_POINTS.length), d.id).toEqual(OPEN_POINTS);
      expect(JSON.stringify(d.blocks), d.id).not.toContain('see above');
    }
  });
  it('states unresolved identity, composition and exposure items for the golden formula', async () => {
    const list = ((await docs)[0].blocks.find((b) => b.t === 'list') as { items: string[] }).items.join('\n');
    for (const x of ['CAS UNVERIFIED', 'PROVISIONAL IDENTITY', 'COMPOSITION NOT ACCEPTED', 'EXPOSURE NOT SET', 'NOT READY FOR ASSESSOR REVIEW', 'FORMULA VERSION NOT SAVED']) expect(list).toContain(x);
  });
});

describe('results never look more certain than the data', () => {
  it('a PASS carries "identified part only" while the formula is incomplete', async () => {
    const t = JSON.stringify((await docs)[1].blocks);
    expect(t).toContain('PASS (identified part only: a minimum)');
    expect(t).not.toMatch(/"PASS \(provisional/);
  });
});

describe('Part B stays empty for the assessor', () => {
  it('has a blank conclusion and empty identity fields: name, qualification, institution, date', async () => {
    const b = (await docs)[1];
    const concl = b.blocks.findIndex((x) => x.t === 'h2' && x.text.startsWith('1. Assessment conclusion'));
    expect(b.blocks[concl + 1].t).toBe('refs');
    expect(b.blocks[concl + 5].t).toBe('fill'); // the conclusion box is still empty, after the legal framework line and the three options
    const fields = b.blocks.find((x) => x.t === 'fields') as { labels: string[] };
    for (const l of ['Name of the safety assessor', 'Qualification', 'Institution', 'Date', 'Signature']) expect(fields.labels.join('|')).toContain(l);
    const html = toHtml(b);
    expect(html).toContain('<table class="fields">');
    expect(html).toMatch(/<th>Institution<\/th><td><\/td>/);
  });
});

describe('template', () => {
  it('the default file in config/ is valid and equals the built-in default', () => {
    const r = parseTemplate(readFileSync(new URL('../../../config/doc-template.json', import.meta.url), 'utf8'));
    expect(r.errors).toEqual([]);
    expect(r.template).toEqual(DEFAULT_TEMPLATE);
    expect(parseTemplate(templateToJson(DEFAULT_TEMPLATE)).template).toEqual(DEFAULT_TEMPLATE);
  });
  it('refuses bad values one by one and keeps the default for them', () => {
    const r = parseTemplate(JSON.stringify({ fontBody: 'Evil; } body{display:none', bodySizePt: 40, headingColor: 'red', headerText: 'Studio X', pageSize: 'Tabloid', logoDataUrl: 'http://x/y.png', showToc: 'yes', surprise: 1 }));
    expect(r.errors).toHaveLength(6);
    expect(r.warnings.join()).toMatch(/surprise/);
    expect(r.template).toEqual({ ...DEFAULT_TEMPLATE, headerText: 'Studio X' });
    expect(parseTemplate('not json').errors[0]).toMatch(/not valid JSON/);
  });
  it('HTML follows the template, and the DRAFT mark cannot be removed by it', async () => {
    const d = (await docs)[0];
    const html = toHtml(d, { ...DEFAULT_TEMPLATE, fontBody: 'Georgia', headerText: 'Studio X Perfumery', footerText: 'Confidential', showToc: false, showPageNumbers: false });
    expect(html).toContain('"Georgia"');
    expect(html).toContain('Studio X Perfumery');
    expect(html).toContain('Confidential');
    expect(html).toContain('DRAFT, not valid until reviewed');
    expect(html).not.toContain('<nav>');
    expect(html).not.toContain('counter(pages)');
    const std = toHtml(d);
    expect(std).toContain('counter(pages)');
    expect(std).toContain('<nav><h2>Contents</h2>');
  });
  it('the logo is embedded in the HTML and in the Word file', async () => {
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const t = { ...DEFAULT_TEMPLATE, logoDataUrl: `data:image/png;base64,${png}` };
    const d = (await docs)[0];
    expect(toHtml(d, t)).toContain('class="logo"');
    const zip = await JSZip.loadAsync(await toDocxBuffer(d, t));
    expect(Object.keys(zip.files).some((f) => f.startsWith('word/media/'))).toBe(true);
  });
  it('Word files have a contents field, page numbers, styles from the template and an updateFields flag', async () => {
    const d = (await docs)[1];
    const zip = await JSZip.loadAsync(await toDocxBuffer(d, { ...DEFAULT_TEMPLATE, fontBody: 'Georgia', headerText: 'Studio X' }));
    const doc = await zip.file('word/document.xml')!.async('string');
    expect(doc).toMatch(/TOC /);
    const part = async (re: RegExp) => (await Promise.all(Object.keys(zip.files).filter((f) => re.test(f)).map((f) => zip.file(f)!.async('string')))).join('');
    const footer = await part(/word\/footer\d*\.xml/);
    expect(footer).toMatch(/PAGE/);
    expect(footer).toMatch(/NUMPAGES/);
    const header = await part(/word\/header\d*\.xml/);
    expect(header).toContain('DRAFT, not valid until reviewed');
    expect(header).toContain('Studio X');
    expect(await zip.file('word/styles.xml')!.async('string')).toContain('Georgia');
    expect(await zip.file('word/settings.xml')!.async('string')).toContain('updateFields');
    const off = await JSZip.loadAsync(await toDocxBuffer(d, { ...DEFAULT_TEMPLATE, showToc: false, showPageNumbers: false }));
    expect(await off.file('word/document.xml')!.async('string')).not.toMatch(/TOC /);
  });
});
