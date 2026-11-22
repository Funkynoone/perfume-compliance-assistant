import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { captureSds, identityVerified, isValidCas, parseFormula, type SubstanceEntry } from '@pc/engine';
import { analyse, emptyProject, type Packs } from './analysis';
import { makeDictionary, syncProject } from './autoMatch';
import { docIfraSummary, ifraStatus } from './report';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const dict = makeDictionary(packs);
const F51 = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
const p = syncProject({ ...emptyProject(), name: 'Golden', formulaText: F51 }, dict, true);
const a = analyse(p, packs);
const by = (name: string) => p.materials.find((m) => [m.name, ...m.aliases].includes(name))!;

// formula name, CAS, status, source fragment (Prompt 12)
const EIGHT: [string, string, string, string][] = [
  ['Romandolide (Firmenich)', '236391-76-7', 'public-web-source', 'rw1612281'],
  ['Applelide (IFF)', '478695-70-4', 'owner-stated', 'rw1033091'],
  ['Pamplefleur (IFF)', '92585-24-5', 'public-web-source', 'rw1047231'],
  ['Clearwood (Firmenich)', '84238-39-1', 'owner-stated', 'rw1085861'],
  ['Stemone (Givaudan)', '22457-23-4', 'owner-stated', 'rw1010311'],
  ['Jasmolactone', '32764-98-0', 'owner-stated', 'scentspiracy.com'],
  ['Pharaone (Givaudan)', '313973-37-4', 'owner-stated', 'rw1584171'],
  ['Ambrostar (Symrise)', '1357064-95-9', 'owner-stated', 'thefragrancefoundry.com'],
];

describe('the eight CAS numbers', () => {
  it('all eight pass the CAS check digit, and the alternate CAS of Clearwood too', () => {
    for (const [name, cas] of EIGHT) expect(isValidCas(cas), name).toBe(true);
    expect(isValidCas('1450625-49-6')).toBe(true);
  });
  it('every one is in the dictionary with its source, retrieval date and status', () => {
    for (const [name, cas, status, src] of EIGHT) {
      const e = packs.substances.records.find((x: SubstanceEntry) => x.cas === cas)!;
      expect(e, name).toBeTruthy();
      expect(e.status, name).toBe(status);
      expect(e.sources.join(' '), name).toContain(src);
      expect(e.sources.join(' '), name).toContain('retrieved 2026-10-19');
    }
  });
  it('the golden formula resolves all 51 lines automatically, 46 to a CAS; six naturals and mixtures stay constituents unknown', () => {
    expect(a.lines).toHaveLength(51);
    expect(p.materials).toHaveLength(51);
    expect(p.materials.every((m) => m.identity!.status === 'auto-matched')).toBe(true);
    expect(a.notChecked).toEqual([]);
    expect(p.materials.filter((m) => m.cas)).toHaveLength(46);
    for (const [name, cas] of EIGHT) expect(by(name).cas, name).toBe(cas);
    expect(a.constituentsUnknown.sort()).toEqual(['Cassis base 345B', 'Coriander seed oil', 'Elemi resinoid', 'Litsea cubeba fruit oil', 'Vertofix (IFF)', 'Vetiver oil Haiti']);
    expect(p.materials.filter((m) => !m.cas).map((m) => m.name).sort()).toEqual(['Cassis base 345B', 'Coriander seed oil', 'Elemi resinoid', 'Litsea cubeba fruit oil', 'Vetiver oil Haiti']);
  });
  it('none of them is verified: a product page is not a dated supplier document', () => {
    for (const [name] of EIGHT) {
      expect(identityVerified(by(name)), name).toBe(false);
      expect(by(name).verification, name).toBeUndefined();
      expect(by(name).notes, name).toMatch(/UNVERIFIED/);
    }
    expect(a.unverifiedMaterials).toHaveLength(46);
    for (const [name] of EIGHT) expect(a.unverifiedMaterials, name).toContain(by(name).name);
    // only an SDS section 3 with a date verifies one
    const r = captureSds(by('Stemone (Givaudan)'), { document: 'Givaudan SDS', date: '2026-10-01', cas: '22457-23-4', composition: [] }, '2026-10-19');
    expect(identityVerified(r.material)).toBe(true);
  });
  it('Clearwood: 84238-39-1 is used, 1450625-49-6 is kept as an alternate and shown, with the note', () => {
    const m = by('Clearwood (Firmenich)');
    expect(m.cas).toBe('84238-39-1');
    expect(m.relatedCas).toEqual(['1450625-49-6']);
    expect(m.notes!.toLowerCase()).toContain('two cas numbers on record, confirm with the supplier sds');
    expect(a.roll.byCas.has('84238-39-1')).toBe(true);
    expect(a.roll.byCas.has('1450625-49-6')).toBe(false); // the alternate is in no check
    expect(a.rollMax.byCas.has('1450625-49-6')).toBe(false);
    for (const f of a.annex) expect(f.matchedCas.some((h) => h.cas === '1450625-49-6')).toBe(false);
    for (const r of a.ifra) expect(r.id).not.toBe('');
  });
  it('Pharaone: the active CAS carries 10 % of the weighed amount, the solvent is not counted', () => {
    const m = by('Pharaone (Givaudan)');
    expect(m.cas).toBe('313973-37-4');
    expect(m.notes).toContain('10 % in dipropylene glycol');
    const line = parseFormula(F51).lines.find((l) => l.name === 'Pharaone (Givaudan)')!;
    expect(line.dilution).toBeCloseTo(0.1, 9);
    const expected = (line.weight * line.dilution) / a.totals.concentrateTotal * 0.15;
    const c = a.roll.byCas.get('313973-37-4')!;
    expect(c.level).toBeCloseTo(expected, 12);
    expect(c.contributors.map((x) => x.material)).toEqual(['Pharaone (Givaudan)']);
    expect(a.rollMax.byCas.get('313973-37-4')!.level).toBeCloseTo(expected, 12);
    expect(a.roll.byCas.has('25265-71-8')).toBe(false); // dipropylene glycol
    // the Annex checks read the active: any finding that matched this line matched on the active CAS
    for (const f of a.annex) for (const h of f.matchedCas.filter((x) => x.materials.includes('Pharaone (Givaudan)'))) expect(h.cas).toBe('313973-37-4');
  });
  it('golden numbers are unchanged: isoeugenol fails Annex III at 0.0604 % and passes IFRA 0.11 %', () => {
    const cos = a.annex.find((f) => f.annex === 'III' && f.ref === '73')!;
    expect(cos.level * 100).toBeCloseTo(0.0604, 4);
    expect(cos.status).toBe('fail');
    expect(a.ifra.find((r) => r.id === 'IFRA_STD_048')!.status).toBe('pass');
    expect(a.totals.concentrateTotal).toBeCloseTo(8.946, 9);
    expect(a.totals.pureTotal).toBeCloseTo(7.464, 9);
    expect(a.roll.byCas.get('24851-98-7')!.level * 100).toBeCloseTo(2.0121, 4);
    expect(a.annexInfo.full).toBe(true);
  });
});

describe('IFRA status when a stricter EU limit is exceeded', () => {
  it('isoeugenol is "IFRA PASS, EU FAIL" in the failure colour, not a plain pass', () => {
    const iso = a.ifra.find((r) => r.id === 'IFRA_STD_048')!;
    expect(iso.status).toBe('pass');
    expect(iso.stricter).toBe('eu');
    expect(iso.euExceeded).toBe(true);
    expect(ifraStatus(iso)).toEqual({ text: 'IFRA PASS, EU FAIL', tone: 'fail' });
  });
  it('rows without an exceeded EU limit keep their plain status', () => {
    const others = a.ifra.filter((r) => r.id !== 'IFRA_STD_048');
    expect(others.every((r) => !r.euExceeded)).toBe(true);
    expect(ifraStatus({ status: 'pass' })).toEqual({ text: 'PASS', tone: 'ok' });
    expect(ifraStatus({ status: 'fail' })).toEqual({ text: 'FAIL', tone: 'fail' });
    expect(ifraStatus({ status: 'fail', euExceeded: true }).text).toBe('IFRA FAIL, EU FAIL');
    expect(ifraStatus({ status: 'needs-review', euExceeded: true })).toEqual({ text: 'READ THE STANDARD, EU FAIL', tone: 'fail' });
    expect(ifraStatus({ status: 'checklist-only' }).tone).toBe('warn');
  });
  it('the IFRA summary document says it too', () => {
    const d = docIfraSummary(a, p, packs, 'h', '2026-10-19');
    const table = d.blocks.find((b) => b.t === 'table' && b.head.includes('Cat 4 limit')) as { rows: string[][] };
    const iso = table.rows.find((r) => r[0].startsWith('048 '))!;
    const last = iso[iso.length - 1];
    expect(last.startsWith('IFRA PASS, EU FAIL')).toBe(true);
    expect(last).not.toMatch(/^PASS/);
    expect(last).toContain('(CAS unverified)'); // the tags stay
    const otne = table.rows.find((r) => r[0].startsWith('068 '))!;
    expect(otne[otne.length - 1]).toMatch(/^PASS/);
  });
});

describe('a header row in the pasted table', () => {
  it('is ignored without a warning; a bad row in the table is still reported', () => {
    const withHeader = analyse({ ...p, formulaText: 'Material,Dilution,Weight\n' + F51 }, packs);
    expect(withHeader.lines).toHaveLength(51);
    expect(withHeader.rejected).toEqual([]);
    const bad = analyse({ ...p, formulaText: 'Material,Dilution,Weight\nNot a data row\n' + F51 }, packs);
    expect(bad.rejected).toEqual(['Not a data row']);
  });
});
