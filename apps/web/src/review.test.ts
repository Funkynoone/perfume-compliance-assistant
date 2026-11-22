import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newMaterial } from '@pc/engine';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { inputHash } from './report';
import { buildAll } from './reports';
import { decisionPoints, fingerprint, isOutdated, reviewSummary, stateOf } from './review';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const base = (): Project => {
  const p = emptyProject();
  p.name = 'Review test';
  p.formulaText = 'Isoeugenol,1,0.036\nLinalool,1,0.28\nElemi resinoid,0.1,0.8\nMystery,1,1';
  p.materials = [newMaterial('Isoeugenol', 'single', { cas: '97-54-1' }), newMaterial('Linalool', 'single', { cas: '78-70-6' }), newMaterial('Elemi resinoid', 'natural')];
  return p;
};

describe('decision points', () => {
  const p = base();
  const dps = decisionPoints(analyse(p, packs), p, packs);
  const ids = dps.map((d) => d.id);
  it('cover identity, constituents, failures, unchecked, exposure, PoD and the fixed judgement items', () => {
    for (const id of ['identity:isoeugenol', 'constituents:elemi resinoid', 'unchecked:Mystery', 'annex:III-73', 'ifra:IFRA_STD_048', 'exposure:daily', 'pod:97-54-1', 'judgement:conclusion', 'judgement:micro']) expect(ids, id).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('nothing is reviewed until the assessor does it', () => {
    expect(reviewSummary(dps, p.review)).toMatchObject({ reviewed: 0, open: dps.length, changed: 0 });
  });
  it('a tick survives unrelated edits but turns into "changed" when its text changes', () => {
    const d = dps.find((x) => x.id === 'exposure:daily')!;
    const entry = { reviewed: true, note: 'ok', fingerprint: fingerprint(d.detail) };
    expect(stateOf(d, entry)).toBe('reviewed');
    const p2 = base();
    p2.exposure.dailyAmountG = 2;
    const d2 = decisionPoints(analyse(p2, packs), p2, packs).find((x) => x.id === 'exposure:daily')!;
    expect(stateOf(d2, entry)).toBe('changed');
    const other = decisionPoints(analyse(p2, packs), p2, packs).find((x) => x.id === 'judgement:micro')!;
    expect(stateOf(other, { reviewed: true, note: '', fingerprint: fingerprint(dps.find((x) => x.id === 'judgement:micro')!.detail) })).toBe('reviewed');
  });
});

describe('outdated flag', () => {
  it('review ticks, name and snapshot do not change the input hash', async () => {
    const p = base();
    const h = await inputHash(p, packs);
    const q = { ...p, review: { x: { reviewed: true, note: 'n' } }, assessorName: 'A', snapshot: { hash: h, date: '2026-10-18', assessor: 'A' } };
    expect(await inputHash(q, packs)).toBe(h);
  });
  it('a formula, library, tox or exposure change makes a frozen review outdated', async () => {
    const p = base();
    const h = await inputHash(p, packs);
    const frozen: Project = { ...p, snapshot: { hash: h, date: '2026-10-18', assessor: 'A' } };
    expect(isOutdated(frozen, h)).toBe(false);
    expect(isOutdated(frozen, await inputHash({ ...frozen, formulaText: frozen.formulaText + '\nX,1,0.1' }, packs))).toBe(true);
    expect(isOutdated(frozen, await inputHash({ ...frozen, exposure: { ...frozen.exposure, dailyAmountG: 3 } }, packs))).toBe(true);
    expect(isOutdated(frozen, await inputHash({ ...frozen, materials: [] }, packs))).toBe(true);
    expect(isOutdated(frozen, await inputHash(frozen, { ...packs, ifra: { ...packs.ifra, version: '52' } }))).toBe(true);
    expect(isOutdated({ ...p }, h)).toBe(false); // nothing frozen yet
  });
});

describe('review record export', () => {
  it('lists states, flags outdated inputs and leaves the signature blank', async () => {
    const p = base();
    const a = analyse(p, packs);
    const d = decisionPoints(a, p, packs)[0];
    p.review[d.id] = { reviewed: true, note: 'checked SDS', reviewedOn: '2026-10-18', fingerprint: fingerprint(d.detail) };
    p.assessorName = 'Test Assessor';
    p.snapshot = { hash: 'deadbeefdeadbeefdeadbeef', date: '2026-10-17', assessor: 'Test Assessor' };
    const rec = (await buildAll(a, p, packs, '2026-10-18')).find((x) => x.id === 'review-record')!;
    const text = JSON.stringify(rec.blocks);
    expect(text).toMatch(/OUTDATED: review was frozen/);
    expect(text).toMatch(/REVIEWED/);
    expect(text).toMatch(/checked SDS/);
    expect(text).toMatch(/never ticks them/);
    expect(rec.blocks.at(-1)).toMatchObject({ t: 'fill' });
  });
});

describe('points of departure by route (Prompt 13 step 2)', () => {
  const withExposure = (): Project => { const p = base(); p.exposure.dailyAmountG = 1; p.exposure.sources.dailyAmountG = 'test'; return p; };
  const legacy = { cas: '78-70-6', podType: 'NOAEL' as const, value: 50, sourceDocument: 'old report', enteredOn: '2026-10-18', assessorConfirmed: true };
  it('an earlier PoD loads as oral, route not confirmed, and the MoS is provisional', () => {
    const p = withExposure();
    p.tox = [legacy];
    const row = analyse(p, packs).mos.find((r) => r.cas === '78-70-6')!;
    expect(row.route).toBe('oral');
    expect(row.routeConfirmed).toBe(false);
    expect(row.provisional).toBe(true);
    const simple = row.sed! > 0 ? 50 / row.sed! : 0;
    expect(row.mos).toBeCloseTo(simple / 2, 6);
  });
  it('a dermal study gives a decision point and no MoS; an entered internal dose gives a provisional MoS and its own point', () => {
    const p = withExposure();
    p.tox = [{ ...legacy, studyRoute: 'dermal', routeConfirmed: true, studyDuration: '90-day' }];
    let a = analyse(p, packs);
    let row = a.mos.find((r) => r.cas === '78-70-6')!;
    expect(row.status).toBe('needs-decision');
    expect(row.mos).toBeUndefined();
    expect(decisionPoints(a, p, packs).map((d) => d.id)).toContain('podsys:78-70-6');
    p.tox = [{ ...p.tox[0], podSysOverride: { value: 5, source: 'dossier p.3', justification: 'in vitro absorption 10 %', assessorConfirmed: false } }];
    a = analyse(p, packs);
    row = a.mos.find((r) => r.cas === '78-70-6')!;
    expect(row.mos).toBeCloseTo(5 / row.sed!, 6);
    expect(row.provisional).toBe(true);
    expect(decisionPoints(a, p, packs).map((d) => d.id)).toContain('podsys:78-70-6');
  });
});
