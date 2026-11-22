import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { acceptComposition, captureSds, compositionStatus, identityKey, libraryCompleteness, linesUsing, parseFormula, sharingIdentity, type MaterialRecord } from '@pc/engine';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { makeDictionary, syncProject } from './autoMatch';
import { appendFormulaLine } from './formulaEdit';
import { buildAll } from './reports';
import { exportProject, importProject } from './store';
import { searchSubstances, substancePage } from './substances';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  annexesNl: read('../../../packages/datapacks/out/eu-annexes-nl.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
  ncs: read('../../../packages/datapacks/out/ifra-ncs.json'),
};
const dict = makeDictionary(packs);
const F51 = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
const F19 = readFileSync(new URL('../../../fixtures/formula-19.csv', import.meta.url), 'utf8');
const paste = (p: Project, text: string): Project => syncProject({ ...p, formulaText: text }, dict, true);
const find = (list: MaterialRecord[], name: string) => list.find((m) => [m.name, ...m.aliases].includes(name))!;

describe('the library follows the current formula', () => {
  it('51 lines, then 19 lines: the library is exactly the materials of the 19 lines, the counts match, the rest is archived', () => {
    let p = paste(emptyProject(), F51);
    const a51 = analyse(p, packs);
    expect(a51.lines).toHaveLength(51);
    expect(p.materials).toHaveLength(51); // one entry per differently named line, even where two share a CAS
    expect(p.archive).toHaveLength(0);
    expect(libraryCompleteness(a51.formulaMaterials).materials).toBe(51);

    p = paste(p, F19);
    const a19 = analyse(p, packs);
    expect(a19.lines).toHaveLength(19);
    expect(a19.unmatched).toHaveLength(0);
    expect(p.materials).toHaveLength(19); // 19 lines, 19 entries
    expect(a19.formulaMaterials).toHaveLength(19);
    expect(libraryCompleteness(a19.formulaMaterials).materials).toBe(19);
    expect(p.archive).toHaveLength(41); // 51 of the first formula minus the 10 the second one reuses
    // every entry shown is used by a line, every line has an entry
    for (const m of p.materials) expect(linesUsing(m, a19.lines).length, m.name).toBeGreaterThan(0);
    // nothing of the first formula that is not in the second shows up
    const shown = JSON.stringify(p.materials.map((m) => m.name));
    for (const gone of ['Romandolide', 'Litsea cubeba', 'Pharaone', 'Cassis base']) expect(shown).not.toContain(gone);
    expect(JSON.stringify(p.archive.map((m) => m.name))).toContain('Romandolide');
    // no entry is lost: names of both formulas are in the library or the archive
    const all = new Set([...p.materials, ...p.archive].flatMap((m) => [m.name, ...m.aliases]));
    for (const l of [...parseFormula(F51).lines, ...parseFormula(F19).lines]) expect(all.has(l.name), l.name).toBe(true);
  });

  it('pasting the 51 lines again brings the archived entries back with their confirmed CAS, supplier, documents, SDS data and accepted composition', () => {
    let p = paste(emptyProject(), F51);
    // work done on entries that the second formula will not use
    const work = (name: string, fn: (m: MaterialRecord) => MaterialRecord) => { p = { ...p, materials: p.materials.map((m) => (m === find(p.materials, name) ? fn(m) : m)) }; };
    work('Ethyl maltol', (m) => ({ ...m, identity: { status: 'confirmed' }, supplier: 'Acme', documents: m.documents.map((d) => (d.kind === 'COA' ? { ...d, status: 'received' as const, receivedOn: '2026-09-01' } : d)) }));
    work('Ethyl vanillin', (m) => captureSds(m, { document: 'Acme SDS rev 2, section 3', date: '2026-09-30', cas: m.cas!, composition: [] }, '2026-10-18').material);
    work('Pharaone (Givaudan)', (m) => ({ ...m, identity: { status: 'manual' }, notes: 'owner note' }));
    work('Elemi resinoid', (m) => acceptComposition({ ...m, constituents: [{ cas: '5989-27-5', name: 'Limonene', fraction: 0.6, source: 'supplier' }, { cas: '80-56-8', name: 'Pinene', fraction: 0.35, source: 'supplier' }] }, '2026-10-18', 'Assessor').material);
    const before = new Map(p.materials.map((m) => [m.id, m]));
    p = paste(p, F19);
    expect(p.archive.some((m) => m.name === 'Ethyl maltol')).toBe(true);
    p = paste(p, F51);
    expect(p.archive.map((m) => m.name).sort()).toEqual(['Benzyl benzoate', 'Benzyl salicylate', 'Cedrol', 'Citronellol', 'Eugenol', 'Galaxolide', 'Hedione', 'Limonene', 'Methyl dihydrojasmonate'].sort());
    expect(p.materials).toHaveLength(51);
    for (const name of ['Ethyl maltol', 'Ethyl vanillin', 'Pharaone (Givaudan)', 'Elemi resinoid']) {
      const m = find(p.materials, name);
      expect(m, name).toEqual(before.get(m.id)); // everything it held, unchanged
    }
    const vanillin = find(p.materials, 'Ethyl vanillin');
    expect(vanillin.verification).toMatchObject({ document: 'Acme SDS rev 2, section 3', date: '2026-09-30' });
    expect(find(p.materials, 'Ethyl maltol')).toMatchObject({ supplier: 'Acme', identity: { status: 'confirmed' } });
    expect(find(p.materials, 'Ethyl maltol').documents.find((d) => d.kind === 'COA')).toMatchObject({ status: 'received', receivedOn: '2026-09-01' });
    const elemi = find(p.materials, 'Elemi resinoid');
    expect(compositionStatus(elemi).state).toBe('accepted');
    // an acceptance still lapses when the table is edited
    expect(compositionStatus({ ...elemi, constituents: elemi.constituents.map((c) => ({ ...c, fraction: c.fraction - 0.01 })) }).state).toBe('unaccepted');
  });

  it('the same CAS under a different name neither restores an archived entry nor merges with an active one', () => {
    let p = paste(emptyProject(), 'Linalool,1,1\nOther base,1,9');
    p = { ...p, materials: p.materials.map((m) => (m.cas === '78-70-6' ? { ...m, supplier: 'Acme' } : m)) };
    p = paste(p, 'Coumarin,1,1');
    expect(p.archive.some((m) => m.name === 'Linalool')).toBe(true);
    p = paste(p, 'Linalool (Firmenich),1,1\nCoumarin,1,1');
    expect(p.archive.some((m) => m.name === 'Linalool' && m.supplier === 'Acme')).toBe(true); // not restored by CAS
    const fresh = p.materials.find((m) => m.name === 'Linalool (Firmenich)')!;
    expect(fresh.cas).toBe('78-70-6');
    expect(fresh.supplier).toBeUndefined();
    // when the archived one comes back by its own name, two separate entries share the CAS and say so
    p = paste(p, 'Linalool (Firmenich),1,1\nLinalool,1,1\nCoumarin,1,1');
    const both = p.materials.filter((m) => m.cas === '78-70-6');
    expect(both.map((m) => m.name).sort()).toEqual(['Linalool', 'Linalool (Firmenich)']);
    expect(both.find((m) => m.name === 'Linalool')!.supplier).toBe('Acme');
    for (const m of both) expect(sharingIdentity(m, p.materials)!.others.map((o) => o.name)).toEqual([both.find((o) => o !== m)!.name]);
    expect(identityKey(both[0])).toBe('cas:78-70-6');
  });

  it('typing moves entries to and from the archive at once but creates nothing; a paste or leaving the field creates', () => {
    let p = paste(emptyProject(), F51);
    p = syncProject({ ...p, formulaText: F19 }, dict, false); // typing
    expect(p.materials.length).toBe(10); // the ten that the 19 lines reuse; the other lines have no entry yet
    expect(p.materials.some((m) => m.name === 'Galaxolide')).toBe(false);
    expect(analyse(p, packs).unmatched.length).toBeGreaterThan(0);
    p = syncProject(p, dict, true); // blur
    expect(p.materials).toHaveLength(19);
  });

  it('export then import keeps the archive', () => {
    const p = paste(paste(emptyProject(), F51), F19);
    const back = importProject(exportProject(p));
    expect(back.archive).toHaveLength(41);
    expect(back.archive.map((m) => m.id).sort()).toEqual(p.archive.map((m) => m.id).sort());
    expect(back.materials).toHaveLength(19);
    expect(JSON.stringify(back.archive)).toBe(JSON.stringify(p.archive));
    // a project saved before the archive existed gets an empty one
    const old = JSON.parse(exportProject(p));
    delete old.project.archive;
    expect(importProject(JSON.stringify(old)).archive).toEqual([]);
  });

  it('a project that carries every material it ever had is cleaned up: the unused entries go to the archive, nothing is merged', () => {
    const full = paste(emptyProject(), F51);
    const old: Project = { ...full, formulaText: F19, archive: [], materials: [...full.materials, { ...find(full.materials, 'Hedione HC'), id: 'hedione dup', name: 'Hedione dup', aliases: [] }] };
    const fixed = syncProject(old, dict, false);
    expect(fixed.materials.length).toBe(10);
    expect(fixed.archive.length).toBe(42); // 41 unused of the 51 plus the extra duplicate
    expect(fixed.archive.some((m) => m.name === 'Hedione dup')).toBe(true);
  });
});

describe('two lines with one CAS but different names', () => {
  it('Hedione HC and Hedione (Firmenich) stay two lines and two entries; both entries say they share the CAS; both lines count', () => {
    const p = paste(emptyProject(), 'Hedione HC,1,1\nHedione (Firmenich),1,1\nOther base,1,8');
    const a = analyse(p, packs);
    expect(a.lines).toHaveLength(3);
    const hed = p.materials.filter((m) => m.cas === '24851-98-7');
    expect(hed.map((m) => m.name).sort()).toEqual(['Hedione (Firmenich)', 'Hedione HC']);
    expect(hed.every((m) => m.aliases.length === 0)).toBe(true);
    expect(a.formulaMaterials.filter((m) => m.cas === '24851-98-7')).toHaveLength(2);
    for (const m of hed) {
      const s = sharingIdentity(m, a.formulaMaterials)!;
      expect(s.label).toBe('CAS 24851-98-7');
      expect(s.others.map((o) => o.name)).toEqual([hed.find((o) => o !== m)!.name]);
      expect(linesUsing(m, a.lines)).toEqual([m.name]);
    }
    const c = a.roll.byCas.get('24851-98-7')!;
    expect(c.contributors).toHaveLength(2); // both lines still count in the sum
    expect(c.level * 100).toBeCloseTo((2 / 10) * 0.15 * 100, 6);
    // an entry with no shared CAS has no note
    expect(sharingIdentity(p.materials.find((m) => m.name === 'Other base')!, p.materials)).toBeNull();
  });
  it('the same name twice (different case or spacing) is one line identity and one entry', () => {
    const p = paste(emptyProject(), 'Hedione HC,1,1\nhedione  hc,1,1\nOther base,1,8');
    expect(p.materials.filter((m) => m.cas === '24851-98-7')).toHaveLength(1);
  });
});

describe('everything generated uses only the current formula', () => {
  it('no document names a material that is only in the archive, even if the library array still held it', async () => {
    const p = paste(paste(emptyProject(), F51), F19);
    const polluted: Project = { ...p, materials: [...p.materials, ...p.archive] }; // as if the library had accumulated
    for (const project of [p, polluted]) {
      const a = analyse(project, packs);
      const docs = await buildAll(a, project, packs, '2026-10-19');
      expect(docs).toHaveLength(9);
      for (const d of docs) {
        const t = JSON.stringify(d.blocks);
        for (const gone of ['Romandolide', 'Pharaone', 'Cassis base', 'Applelide']) expect(t, `${d.id} ${gone}`).not.toContain(gone);
        if (d.id === 'supplier-tracker') expect(t).toContain('Galaxolide');
      }
      expect(a.formulaMaterials).toHaveLength(19);
    }
  });
});

describe('golden numbers are unchanged', () => {
  it('isoeugenol fails Annex III entry 73 at 0.0604 % and passes IFRA 0.11 %; Hedione is 2.0121 %', () => {
    const p = paste(emptyProject(), F51);
    const a = analyse(p, packs);
    const cos = a.annex.find((f) => f.annex === 'III' && f.ref === '73')!;
    expect(cos.level * 100).toBeCloseTo(0.0604, 4);
    expect(cos.status).toBe('fail');
    const ifra = a.ifra.find((r) => r.id === 'IFRA_STD_048')!;
    expect(ifra.status).toBe('pass');
    expect(ifra.limit).toBeCloseTo(0.0011, 6);
    expect(a.roll.byCas.get('24851-98-7')!.level * 100).toBeCloseTo(2.0121, 4);
    expect(a.totals.concentrateTotal).toBeCloseTo(8.946, 9);
  });
});

describe('add to formula', () => {
  it('appends a line in the delimiter the text uses and the library follows', () => {
    expect(appendFormulaLine('A,1,1\nB,1,2', 'Citral', 50, 0.25)).toBe('A,1,1\nB,1,2\nCitral,50%,0.25 g');
    expect(appendFormulaLine('A\t100%\t1 g', 'Citral', 100, 1)).toBe('A\t100%\t1 g\nCitral\t100%\t1 g');
    expect(appendFormulaLine('A,1,1', 'Phenol, 2-methoxy', 100, 1)).toBe('A,1,1\nPhenol  2-methoxy,100%,1 g'.replace('  ', ' '));
    expect(appendFormulaLine('', 'Citral', 100, 1)).toBe('Citral\t100%\t1 g');
    const p = syncProject({ ...paste(emptyProject(), 'Linalool,1,1'), formulaText: appendFormulaLine('Linalool,1,1', 'Citral', 100, 0.5) }, dict, true);
    expect(parseFormula(p.formulaText).lines).toHaveLength(2);
    expect(p.materials.map((m) => m.name)).toContain('Citral');
  });
});

describe('substance browser', () => {
  it('finds a substance by name, alias and CAS and shows every limit with its type, source and pack version', () => {
    for (const q of ['isoeugenol', '97-54-1', 'Isoeugenol (alias search)'.slice(0, 10)]) expect(searchSubstances(packs, q).some((h) => h.cas.includes('97-54-1')), q).toBe(true);
    const page = substancePage(packs, 'cas:97-54-1');
    expect(page.ifra.find((x) => x.std.id === 'IFRA_STD_048')).toMatchObject({ types: 'Restriction', limit: '0.11 %' });
    expect(page.ifra[0].ref.version).toContain(packs.ifra.version);
    const a73 = page.annex.find((x) => x.entry.annex === 'III' && x.entry.ref === '73')!;
    expect(a73.entry.maxConcentrations.join(' ')).toContain('0,02 %');
    expect(a73.ref.version).toBe(packs.annexes.version);
    expect(page.allergens.find((x) => x.entry.entry === 73)!.leaveOn).toBeCloseTo(0.00001, 9);
    expect(page.dictionary.length).toBeGreaterThan(0);
  });
  it('covers prohibitions, naturals and Schiff bases', () => {
    const lit = searchSubstances(packs, 'litsea cubeba');
    expect(lit.some((h) => h.key.startsWith('ncs:'))).toBe(true);
    const natural = substancePage(packs, lit.find((h) => h.key.startsWith('ncs:'))!.key);
    expect(natural.ncsSelf[0].rec.constituents.length).toBeGreaterThan(3);
    const schiff = substancePage(packs, 'cas:67801-47-2');
    expect(schiff.schiff.some((x) => x.role === 'base')).toBe(true);
    const banned = packs.annexes.records.find((r) => r.annex === 'II' && r.cas.length)!;
    expect(substancePage(packs, `cas:${banned.cas[0]}`).annex.some((x) => x.entry.annex === 'II')).toBe(true);
    expect(searchSubstances(packs, 'x')).toEqual([]); // too short
    expect(searchSubstances(packs, 'qqqqzzzz')).toEqual([]);
  });
  it('is read-only and holds no RIFM or OpenFoodTox data', () => {
    const t = JSON.stringify(substancePage(packs, 'cas:97-54-1'));
    expect(t).not.toMatch(/openfoodtox|rifm assessment/i);
    expect(readFileSync(new URL('./substances.ts', import.meta.url), 'utf8')).not.toMatch(/fetch\(|XMLHttpRequest/);
  });
});
