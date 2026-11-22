import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compareFormulas, formulaToText, parseFormula, withWeight } from '@pc/engine';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { autoCreateEntries, confirmAll, makeDictionary } from './autoMatch';
import { compareAnalyses } from './compare';
import { inputHash } from './report';
import { buildAll } from './reports';
import { decisionPoints, fingerprint } from './review';
import { ensureVersion, hasUnsavedEdits, recordIssued, reportStates, saveVersion, versionLabel } from './versions';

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
  p.materials = confirmAll({ ...p, materials: autoCreateEntries(p, dict) });
  return p;
};

describe('what-if on the real golden formula', () => {
  const p = golden();
  const a = analyse(p, packs);
  const row = a.whatIf.find((r) => r.lineName === 'Isoeugenol')!;

  it('isoeugenol: about 0.0119 g instead of 0.036 g, bound by the EU Annex III cap, with the arithmetic', () => {
    expect(row.status).toBe('reduce');
    expect(row.target.source).toMatch(/EU Annex III entry 73/);
    expect(row.maxWeight!).toBeCloseTo(0.0119, 4);
    expect(row.arithmetic.join('\n')).toMatch(/D0 = 8\.946 - 0\.03600 = 8\.910 g/);
    expect(row.otherTargets.some((o) => /IFRA STD 048/.test(o.label))).toBe(true);
  });
  it('lists the near-limit substances too (above 80 % of a limit)', () => {
    const names = a.whatIf.map((r) => r.lineName);
    expect(names).toContain('Isoeugenol');
    for (const r of a.whatIf) expect(r.utilisation).toBeGreaterThan(0.8);
  });
  it('applying the reduction lowers the substance, passes the cap, and shifts other levels slightly', () => {
    const lines = parseFormula(p.formulaText).lines;
    const w = Math.floor(row.maxWeight! * 1e5) / 1e5;
    const after = analyse({ ...p, formulaText: formulaToText(withWeight(lines, row.lineIndex, w)) }, packs);
    const f0 = a.annex.find((f) => f.annex === 'III' && f.ref === '73')!;
    const f1 = after.annex.find((f) => f.annex === 'III' && f.ref === '73')!;
    expect(f1.level).toBeLessThan(f0.level);
    expect(f1.status).toBe('pass');
    expect(f1.level).toBeLessThanOrEqual(0.0002);
    // the concentrate is smaller, so an unchanged material is a bit more concentrated
    expect(after.roll.byCas.get('54464-57-2')!.level).toBeGreaterThan(a.roll.byCas.get('54464-57-2')!.level);
    const changes = compareAnalyses(a, after);
    const st = changes.find((c) => c.kind === 'EU Annex' && c.key === 'III-73')!;
    expect(st).toMatchObject({ change: 'status', worse: false });
    expect(st.before!.status).toBe('fail');
    expect(st.after!.status).toBe('pass');
    expect(changes.some((c) => c.change === 'level' && c.direction === 'up' && !c.worse)).toBe(true); // other levels rose slightly: shown, but not called worse
  });
});

describe('stress check', () => {
  it('the pure-only reading changes the levels of diluted materials and is a separate run', () => {
    const p = golden();
    const main = analyse(p, packs);
    const stress = analyse({ ...p, mode: 'pure-only' }, packs);
    expect(stress.totals.pureTotal).toBeCloseTo(7.464, 9);
    // 8.946 / 7.464 = 1.1986: levels of undiluted materials are about 20 % higher
    expect(stress.roll.byCas.get('97-54-1')!.level / main.roll.byCas.get('97-54-1')!.level).toBeCloseTo(8.946 / 7.464, 6);
    expect(main.annex.find((f) => f.ref === '73')!.level).not.toBe(stress.annex.find((f) => f.ref === '73')!.level);
  });
});

describe('formula versions', () => {
  it('a new version keeps the old one, numbers it, hashes it and normalises the formula', async () => {
    const p = golden();
    const lines = parseFormula(p.formulaText).lines;
    const iso = lines.findIndex((l) => l.name === 'Isoeugenol');
    const next = await saveVersion(p, packs, 'Reduced isoeugenol', { formulaText: formulaToText(withWeight(lines, iso, 0.0118)) });
    expect(next.versions.map((v) => v.number)).toEqual([1, 2]);
    expect(next.currentVersion).toBe(2);
    expect(next.versions[1]).toMatchObject({ note: 'Reduced isoeugenol', parent: 1 });
    expect(next.versions[0].hash).toMatch(/^[0-9a-f]{64}$/);
    expect(next.versions[1].hash).not.toBe(next.versions[0].hash);
    expect(hasUnsavedEdits(next)).toBe(false);
    expect(hasUnsavedEdits({ ...next, formulaText: next.formulaText + '\nX,1,0.1' })).toBe(true);
    expect(versionLabel(next)).toMatch(/^Formula version 2 of 2 \(saved \d{4}-\d{2}-\d{2}, hash [0-9a-f]{12}\)$/);
  });
  it('version compare lists exactly the changed lines', async () => {
    const p = golden();
    const lines = parseFormula(p.formulaText).lines;
    const iso = lines.findIndex((l) => l.name === 'Isoeugenol');
    const next = await saveVersion(p, packs, 'Reduced isoeugenol', { formulaText: formulaToText(withWeight(lines, iso, 0.0118)) });
    const d = compareFormulas(parseFormula(next.versions[0].formulaText).lines, parseFormula(next.versions[1].formulaText).lines);
    expect(d.changed).toEqual([{ name: 'Isoeugenol', before: { dilution: 1, weight: 0.036 }, after: { dilution: 1, weight: 0.0118 } }]);
    expect(d.added).toEqual([]);
    expect(d.removed).toEqual([]);
    expect(d.unchanged).toBe(50);
  });
  it('ticks whose text changed are cleared with a note; the old version keeps its review and snapshot', async () => {
    const p = golden();
    const a = analyse(p, packs);
    const dps = decisionPoints(a, p, packs);
    const iso = dps.find((d) => d.id === 'annex:III-73')!;
    const micro = dps.find((d) => d.id === 'judgement:micro')!;
    p.review = {
      [iso.id]: { reviewed: true, note: 'seen', reviewedOn: '2026-10-18', fingerprint: fingerprint(iso.detail) },
      [micro.id]: { reviewed: true, note: 'rationale written', reviewedOn: '2026-10-18', fingerprint: fingerprint(micro.detail) },
    };
    p.assessorName = 'Test Assessor';
    p.snapshot = { hash: 'abc', date: '2026-10-18', assessor: 'Test Assessor' };
    const lines = parseFormula(p.formulaText).lines;
    const idx = lines.findIndex((l) => l.name === 'Isoeugenol');
    const next = await saveVersion(p, packs, 'Reduced isoeugenol', { formulaText: formulaToText(withWeight(lines, idx, 0.0118)) });
    expect(next.snapshot).toBeUndefined();
    expect(next.review['judgement:micro'].reviewed).toBe(true); // text unchanged: tick kept
    expect(next.review['annex:III-73']?.reviewed ?? false).toBe(false); // the failure text changed: tick cleared
    const old = next.versions.find((v) => v.number === 1)!;
    expect(old.review![iso.id].reviewed).toBe(true);
    expect(old.snapshot).toEqual({ hash: 'abc', date: '2026-10-18', assessor: 'Test Assessor' });
    expect(old.assessorName).toBe('Test Assessor');
  });
});

describe('outdated reports', () => {
  it('a report issued for version 1 is outdated after any change: new version, an edit, a library change, a pack change', async () => {
    let p = await ensureVersion(golden());
    const h1 = await inputHash(p, packs);
    p = recordIssued(p, { id: 'cpsr-a', title: 'CPSR Part A' }, h1);
    expect(reportStates(p, h1)).toMatchObject([{ doc: 'cpsr-a', outdated: false, version: 1 }]);

    // an edit of the working formula
    const edited = { ...p, formulaText: p.formulaText + '\nGeraniol,1,0.001' };
    expect(reportStates(edited, await inputHash(edited, packs))[0].outdated).toBe(true);
    // a library change
    const lib = { ...p, materials: p.materials.map((m, i) => (i === 0 ? { ...m, supplier: 'Other' } : m)) };
    expect(reportStates(lib, await inputHash(lib, packs))[0].outdated).toBe(true);
    // a data pack change
    const packs2: Packs = { ...packs, ifra: { ...packs.ifra, version: '52' } };
    expect(reportStates(p, await inputHash(p, packs2))[0].outdated).toBe(true);
    // a new version
    const lines = parseFormula(p.formulaText).lines;
    const v2 = await saveVersion(p, packs, 'Reduced', { formulaText: formulaToText(withWeight(lines, 0, 1)) });
    const states = reportStates(v2, await inputHash(v2, packs));
    expect(states[0]).toMatchObject({ outdated: true, version: 1 });
    expect(states[0].reason).toMatch(/issued for version 1; the formula is now version 2/);
  });
  it('ticking the review or saving a name does not make a report outdated, the formula does', async () => {
    let p = await ensureVersion(golden());
    const h = await inputHash(p, packs);
    p = recordIssued(p, { id: 'x', title: 'X' }, h);
    const ticked = { ...p, assessorName: 'A', review: { a: { reviewed: true, note: '' } } };
    expect(reportStates(ticked, await inputHash(ticked, packs))[0].outdated).toBe(false);
  });
  it('every document footer carries the formula version', async () => {
    const p = await ensureVersion(golden());
    const docs = await buildAll(analyse(p, packs), p, packs, '2026-10-18');
    for (const d of docs) expect(d.footer, d.id).toMatch(/Formula version 1 of 1/);
    const unsaved = { ...p, formulaText: p.formulaText + '\nGeraniol,1,0.001' };
    expect((await buildAll(analyse(unsaved, packs), unsaved, packs, '2026-10-18'))[0].footer).toMatch(/unsaved edits/);
    const rec = docs.find((d) => d.id === 'review-record')!;
    expect(JSON.stringify(rec.blocks)).toMatch(/Formula version 1 of 1[^"]*: this review belongs to that version/);
  });
});
