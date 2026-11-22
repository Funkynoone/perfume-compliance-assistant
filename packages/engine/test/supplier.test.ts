import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildSupplierRequests, captureSds, compositionToConstituents, computeFormula, identityVerified, isValidEc, markRequested, materialStatus, newMaterial,
  parseFormula, parsePercentRange, parseSdsComposition, readiness, requestToText, requestsToCsv, rollup, setDocStatus, toRollupLibrary,
} from '../src';

const TODAY = '2026-10-18';
const doc = (cas: string, date = '2026-10-01') => ({ document: 'Acme SDS rev. 3, section 3', date, cas, composition: [] });

describe('EC number check digit', () => {
  it('accepts the supplier numbers from the Givaudan data and rejects a wrong digit', () => {
    expect(isValidEc('204-846-3')).toBe(true);
    expect(isValidEc('249-120-7')).toBe(true);
    expect(isValidEc('204-846-4')).toBe(false);
    expect(isValidEc('2048463')).toBe(false);
  });
});

describe('SDS section 3 capture: a CAS is verified only from a supplier document with a date', () => {
  const lin = () => newMaterial('Linalool', 'single', { cas: '78-70-6' });
  it('a CAS held in the library, even a valid one, is unverified', () => {
    expect(identityVerified(lin())).toBe(false);
  });
  it('capture with document, date and CAS verifies it and marks the SDS received', () => {
    const r = captureSds(lin(), { ...doc('78-70-6'), ec: '201-134-4' }, TODAY);
    expect(r.errors).toEqual([]);
    expect(identityVerified(r.material)).toBe(true);
    expect(r.material.verification).toMatchObject({ date: '2026-10-01', capturedOn: TODAY, cas: '78-70-6' });
    expect(r.material.documents.find((d) => d.kind === 'SDS')!.status).toBe('received');
    expect(r.material.ec).toContain('201-134-4');
  });
  it('refuses a missing date, a bad date, a future date, no document name, a bad CAS and a bad EC', () => {
    expect(captureSds(lin(), { ...doc('78-70-6', ''), }, TODAY).errors.join()).toMatch(/date of the document/);
    expect(captureSds(lin(), doc('78-70-6', '2026-02-31'), TODAY).errors.join()).toMatch(/date of the document/);
    expect(captureSds(lin(), doc('78-70-6', '2027-01-01'), TODAY).errors.join()).toMatch(/future/);
    expect(captureSds(lin(), { ...doc('78-70-6'), document: ' ' }, TODAY).errors.join()).toMatch(/Name the document/);
    expect(captureSds(lin(), doc('78-70-7'), TODAY).errors.join()).toMatch(/not a valid CAS/);
    expect(captureSds(lin(), { ...doc('78-70-6'), ec: '201-134-5' }, TODAY).errors.join()).toMatch(/not a valid EC/);
    const bad = captureSds(lin(), doc('78-70-7'), TODAY);
    expect(identityVerified(bad.material)).toBe(false);
  });
  it('a supplier CAS that differs from the library wins, with a warning and the old number kept', () => {
    const m = newMaterial('Ambrettolide', 'single', { cas: '123-69-3' });
    const r = captureSds(m, doc('28645-51-4'), TODAY);
    expect(r.warnings.join()).toMatch(/library had 123-69-3/);
    expect(r.material.cas).toBe('28645-51-4');
    expect(r.material.verification!.previousCas).toBe('123-69-3');
    expect(identityVerified(r.material)).toBe(true);
  });
  it('editing the CAS after verification un-verifies it', () => {
    const v = captureSds(lin(), doc('78-70-6'), TODAY).material;
    expect(identityVerified({ ...v, cas: '106-24-1' })).toBe(false);
  });
  it('a natural needs a composition; ranges are parsed and the upper bound is the cautious reading', () => {
    const n = newMaterial('Litsea cubeba oil', 'natural');
    expect(captureSds(n, doc(''), TODAY).errors.join()).toMatch(/at least one composition row/);
    const { rows, rejected } = parseSdsComposition('Citral\t5392-40-5\t204-075-2\t≥ 25 - < 50 %\nGeraniol; 106-24-1; 1-2.5\nWater 7732-18-X 5\nnonsense');
    expect(rejected).toHaveLength(2);
    expect(rows[0]).toMatchObject({ cas: '5392-40-5', ec: '204-075-2', min: 25, max: 50, name: 'Citral' });
    expect(rows[1]).toMatchObject({ cas: '106-24-1', min: 1, max: 2.5 });
    const r = captureSds(n, { ...doc(''), composition: rows }, TODAY);
    expect(r.errors).toEqual([]);
    expect(identityVerified(r.material)).toBe(true);
    const { constituents } = compositionToConstituents(rows);
    expect(constituents[0]).toMatchObject({ cas: '5392-40-5', fraction: 0.5, source: 'estimated' });
    expect(parsePercentRange('<1')).toEqual({ max: 1 });
    expect(parsePercentRange('0,1 - 1')).toEqual({ min: 0.1, max: 1 });
    expect(parsePercentRange('abc')).toBeNull();
  });
});

describe('unverified identity is a warning in the engine', () => {
  const lines = parseFormula('Linalool,1,1\nUnknown,1,1\nOther,1,8').lines;
  const lin = newMaterial('Linalool', 'single', { cas: '78-70-6' });
  const run = (m: typeof lin) => rollup(computeFormula(lines, 0.1), toRollupLibrary(lines, [m]));
  it('lists an identified material whose CAS was not read from a supplier document', () => {
    expect(run(lin).unverified).toEqual(['Linalool']);
  });
  it('does not list it once verified', () => {
    expect(run(captureSds(lin, doc('78-70-6'), TODAY).material).unverified).toEqual([]);
  });
  it('the golden fixture lib carries an explicit unverified flag, so none of its CAS is silently trusted', () => {
    const golden = readFileSync(new URL('./golden.test.ts', import.meta.url), 'utf8');
    expect(golden).toContain('casVerified: false');
  });
});

describe('request pack', () => {
  const a = newMaterial('Linalool', 'single', { cas: '78-70-6', supplier: 'Acme', supplierEmail: 'sales@acme.example' });
  const b = newMaterial('Litsea cubeba oil', 'natural', { supplier: 'Acme' });
  const c = newMaterial('Hedione', 'single', { cas: '24851-98-7', supplier: 'Beta, "BV"' });
  const d = newMaterial('Mystery', 'single');
  a.documents.find((x) => x.kind === 'SDS')!.status = 'received';
  a.documents.find((x) => x.kind === 'COA')!.status = 'requested';
  it('groups by supplier, lists documents with the required wording, composition only for naturals', () => {
    const rs = buildSupplierRequests([a, b, c, d], { sender: 'Perfumer', company: 'Studio' });
    expect(rs.map((r) => r.supplier)).toEqual(['(supplier not set)', 'Acme', 'Beta, "BV"']);
    const acme = rs.find((r) => r.supplier === 'Acme')!;
    expect(acme.items.map((i) => i.material)).toEqual(['Linalool', 'Litsea cubeba oil']);
    const text = requestToText(acme);
    expect(text).toContain('To: sales@acme.example');
    expect(text).toContain('IFRA certificate of conformity, 51st Amendment');
    expect(text).toContain('Regulation (EU) 2023/1545');
    expect(text).toContain('above 0.001 % w/w');
    expect(text).toContain('Safety data sheet'); // for the natural
    expect(acme.items[0].docs).toEqual(['IFRA_CERT', 'ALLERGEN_DECL']); // SDS received, COA already requested
    expect(acme.items[1].docs).toContain('COMPOSITION');
    expect(acme.items[0].docs).not.toContain('COMPOSITION');
    expect(text).toContain('CAS 78-70-6 as we hold it, please confirm');
    expect(rs[0].body).toContain('CAS not yet known');
  });
  it('can include documents that were requested before', () => {
    const rs = buildSupplierRequests([a], { sender: 'P', includeRequested: true });
    expect(rs[0].items[0].docs).toContain('COA');
  });
  it('nothing to ask when everything is received', () => {
    const done = newMaterial('X', 'single', { cas: '78-70-6', supplier: 'S' });
    done.documents.forEach((x) => { x.status = 'reviewed'; });
    expect(buildSupplierRequests([done], { sender: 'P' })).toEqual([]);
  });
  it('CSV quotes commas and quotes, flags unverified CAS, guards against spreadsheet formulas', () => {
    const e = newMaterial('=cmd', 'single', { cas: '78-70-6', supplier: 'S' });
    const csv = requestsToCsv(buildSupplierRequests([c, e], { sender: 'P' }));
    expect(csv.split('\r\n')[0]).toBe('Supplier,Supplier email,Material,Type,CAS held,CAS status,Documents requested');
    expect(csv).toContain('"Beta, ""BV"""');
    expect(csv).toContain("'=cmd");
    expect(csv).toContain('UNVERIFIED');
  });
  it('marking as requested sets the status and date for exactly the listed documents', () => {
    const rs = buildSupplierRequests([a, b], { sender: 'P' });
    const next = markRequested([a, b], rs, TODAY);
    expect(next[0].documents.find((x) => x.kind === 'IFRA_CERT')).toMatchObject({ status: 'requested', requestedOn: TODAY });
    expect(next[0].documents.find((x) => x.kind === 'SDS')!.status).toBe('received');
    expect(materialStatus(next[1]).requestedDocs).toHaveLength(5);
  });
});

describe('readiness for assessor review', () => {
  const lin = newMaterial('Linalool', 'single', { cas: '78-70-6' });
  const none = newMaterial('Pharaone', 'single');
  it('is blocked until each material has a verified identity', () => {
    const r = readiness([lin, none]);
    expect(r.ready).toBe(false);
    expect(r.blockers.map((b) => b.reason)).toEqual(['CAS not verified from a supplier document', 'no CAS number or composition']);
  });
  it('passes when every identity is verified', () => {
    expect(readiness([captureSds(lin, doc('78-70-6'), TODAY).material]).ready).toBe(true);
  });
  it('a documented exception (reason and date) lets a material through and is listed; an empty reason does not', () => {
    expect(readiness([{ ...lin, readyException: { reason: '  ', date: TODAY } }]).ready).toBe(false);
    expect(readiness([{ ...lin, readyException: { reason: 'Supplier closed, SDS requested twice', date: 'x' } }]).ready).toBe(false);
    const r = readiness([{ ...lin, readyException: { reason: 'Supplier closed, SDS requested twice', date: TODAY } }]);
    expect(r.ready).toBe(true);
    expect(r.excepted[0]).toMatchObject({ name: 'Linalool', date: TODAY });
  });
  it('becomes blocked again if a verified CAS is edited afterwards', () => {
    const v = captureSds(lin, doc('78-70-6'), TODAY).material;
    expect(readiness([{ ...v, cas: '106-24-1' }]).ready).toBe(false);
  });
});

describe('tracker status changes keep the dates honest', () => {
  it('sets each date on first reaching a step and clears it when the step is undone', () => {
    let m = newMaterial('Linalool', 'single', { cas: '78-70-6' });
    m = setDocStatus(m, 'SDS', 'requested', '2026-10-01');
    m = setDocStatus(m, 'SDS', 'received', '2026-10-05');
    m = setDocStatus(m, 'SDS', 'reviewed', '2026-10-06');
    expect(m.documents.find((d) => d.kind === 'SDS')).toMatchObject({ status: 'reviewed', requestedOn: '2026-10-01', receivedOn: '2026-10-05', reviewedOn: '2026-10-06' });
    m = setDocStatus(m, 'SDS', 'received', '2026-10-07');
    expect(m.documents.find((d) => d.kind === 'SDS')!.reviewedOn).toBeUndefined();
    m = setDocStatus(m, 'SDS', 'missing', '2026-10-08');
    expect(m.documents.find((d) => d.kind === 'SDS')).toEqual({ kind: 'SDS', status: 'missing' });
    expect(m.documents).toHaveLength(4);
  });
  it('a reviewed or received document no longer counts as a gap', () => {
    let m = newMaterial('Linalool', 'single', { cas: '78-70-6' });
    m = setDocStatus(m, 'SDS', 'reviewed', '2026-10-06');
    expect(materialStatus(m).missingDocs).not.toContain('SDS');
  });
});
