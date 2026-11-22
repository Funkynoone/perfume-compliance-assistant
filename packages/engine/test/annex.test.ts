import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  annexCheck, buildAnnexIndex, classifyScope, computeFormula, legalLimits, matchAnnex, parseFormula, readCaps, rollup,
  type EuAnnexEntry, type MaterialLibrary, type RollupResult,
} from '../src';

// built by `npm run data:build`; gitignored like the other packs
const pack = JSON.parse(readFileSync(new URL('../../datapacks/out/eu-annexes.json', import.meta.url), 'utf8'));
const index = buildAnnexIndex(pack.records);
const get = (annex: string, ref: string): EuAnnexEntry => pack.records.find((e: EuAnnexEntry) => e.annex === annex && e.ref === ref);

const rollOf = (levels: Record<string, number>): RollupResult => ({
  byCas: new Map(Object.entries(levels).map(([c, level]) => [c, { level, contributors: [{ material: `m-${c}`, level }] }])),
  unidentified: [], assumedPure: [], incomplete: [], unverified: [],
});
const entry = (p: Partial<EuAnnexEntry>): EuAnnexEntry => ({
  annex: 'III', ref: '9999', refNumber: 9999, blank: false, names: ['Test substance'], inci: [], cas: ['50-00-0'], ec: [], casInvalid: [],
  productTypes: [], maxConcentrations: [], other: [], wording: [], provenance: 'test', ...p,
});

describe('matching: CAS first, then EC, then exact normalised name, never fuzzy', () => {
  it('CAS match has confidence 1', () => {
    const m = matchAnnex({ cas: '97-54-1' }, index);
    expect(m.map((x) => `${x.entry.annex}-${x.entry.ref}`)).toContain('III-73');
    expect(m.every((x) => x.via === 'cas' && x.confidence === 1)).toBe(true);
  });
  it('an invalid CAS is not used; EC is the next key (confidence 0.9)', () => {
    const m = matchAnnex({ cas: '97-54-2', ec: ['202-590-7'] }, index);
    expect(m.map((x) => x.entry.ref)).toEqual(['73']);
    expect(m[0]).toMatchObject({ via: 'ec', confidence: 0.9 });
  });
  it('an exact normalised name is the last key (confidence 0.7)', () => {
    const m = matchAnnex({ names: ['ISOEUGENOL'] }, index);
    expect(m.map((x) => x.entry.ref)).toContain('73');
    expect(m.every((x) => x.via === 'name' && x.confidence === 0.7)).toBe(true);
  });
  it('a near miss in the name matches nothing', () => {
    expect(matchAnnex({ names: ['Isoeugenl', 'Isoeugenol X'] }, index)).toEqual([]);
  });
  it('CAS wins: EC and name are not consulted when the CAS matched', () => {
    const m = matchAnnex({ cas: '78-70-6', ec: ['202-590-7'], names: ['Isoeugenol'] }, index);
    expect(m.map((x) => x.entry.ref)).toEqual(['84']);
  });
  it('a CAS that exists only in a hit entry is found through any of its CAS numbers (group entry)', () => {
    expect(matchAnnex({ cas: '5932-68-3' }, index).map((x) => x.entry.ref)).toContain('73');
  });
});

describe('reading an entry', () => {
  it('scope classes', () => {
    expect(classifyScope('Other products')).toBe('general');
    expect(classifyScope('Hydroalcoholic-based fragrances (except hydroalcoholic-based fragrances intended for children below 3 years of age)')).toBe('explicit');
    expect(classifyScope('fine fragrance')).toBe('explicit');
    expect(classifyScope('Oral products')).toBe('no');
    expect(classifyScope('All rinse-off products')).toBe('no');
    expect(classifyScope('All cosmetic products with the exception of oral products')).toBe('general');
    expect(classifyScope('Hair waving products')).toBe('no');
    expect(classifyScope('Frobnicators')).toBe('unknown');
  });
  it('isoeugenol entry 73: the cap belongs to "Other products", oral has none', () => {
    const caps = readCaps(get('III', '73'))!;
    expect(caps).toHaveLength(1);
    expect(caps[0]).toMatchObject({ label: 'b', scope: 'Other products', value: 0.0002, scopeClass: 'general' });
  });
  it('Tonalid entry 182 has an explicit fine fragrance cap of 2.5 %', () => {
    const caps = readCaps(get('III', '182'))!;
    expect(caps.find((c) => c.scopeClass === 'explicit')).toMatchObject({ scope: 'fine fragrance', value: 0.025 });
  });
  it('unreadable figures give null, never a guess', () => {
    expect(readCaps(entry({ maxConcentrations: ['0,5 mg/kg'] }))).toBeNull();
    expect(readCaps(entry({ maxConcentrations: ['10 % (as Al)'] }))).toBeNull();
    expect(readCaps(entry({ maxConcentrations: ['see conditions'] }))).toBeNull();
  });
});

describe('Annex III rules on real entries', () => {
  const run = (levels: Record<string, number>, justifications?: Record<string, string>) => annexCheck(rollOf(levels), { index, justifications });
  const find = (r: ReturnType<typeof run>, ref: string, annex = 'III') => r.find((f) => f.annex === annex && f.ref === ref)!;

  it('isoeugenol above 0.02 % fails, at the cap passes, below passes', () => {
    expect(find(run({ '97-54-1': 0.000604 }), '73')).toMatchObject({ status: 'fail', cap: 0.0002 });
    expect(find(run({ '97-54-1': 0.0002 }), '73').status).toBe('pass');
    expect(find(run({ '97-54-1': 0.0001 }), '73').status).toBe('pass');
  });
  it('the reason carries the entry, the cap and the scope', () => {
    const f = find(run({ '97-54-1': 0.000604 }), '73');
    expect(f.reason).toMatch(/Annex III entry 73/);
    expect(f.reason).toMatch(/cap 0\.02 %/);
    expect(f.reason).toMatch(/Other products/);
    expect(f.wording.join(' ')).toMatch(/\(b\) 0,02 %/);
  });
  it('hexyl salicylate uses the explicit hydroalcoholic fragrance cap of 2 %, not the 0.3 % leave-on cap', () => {
    const f = find(run({ '6259-76-3': 0.0335 / 100 }), '380');
    expect(f).toMatchObject({ status: 'pass', cap: 0.02 });
    expect(f.reason).toMatch(/specific fragrance limit takes precedence/);
    expect(f.reason).toMatch(/below 3 years/);
    expect(find(run({ '6259-76-3': 0.025 }), '380').status).toBe('fail');
  });
  it('Tonalid uses the explicit fine fragrance cap of 2.5 %', () => {
    expect(find(run({ '1506-02-1': 0.0352 / 100 }), '182')).toMatchObject({ status: 'pass', cap: 0.025 });
  });
  it('group entry: rose ketone levels are summed over the member CAS', () => {
    const f = find(run({ '23696-85-7': 0.00012, '23726-94-5': 0.00012 }), '157');
    expect(f.matchedCas).toHaveLength(2);
    expect(f.level).toBeCloseTo(0.00024, 9);
    expect(f.status).toBe('fail');
    expect(f.reason).toMatch(/Group entry/);
  });
  it('label-only entries are not a pass: they say so', () => {
    const f = find(run({ '91-64-5': 0.001 }), '77');
    expect(f.status).toBe('label-only');
    expect(f.reason).toMatch(/only requires/);
  });
  it('an entry whose scopes cannot be matched to a perfume becomes "needs assessor decision" with the full wording', () => {
    const hair = pack.records.find((e: EuAnnexEntry) => e.annex === 'III' && e.ref === '2a');
    const r = annexCheck(rollOf({ [hair.cas[0]]: 0.001 }), { index });
    const f = r.find((x) => x.ref === '2a')!;
    expect(f.status).toBe('needs-decision');
    expect(f.wording.length).toBeGreaterThan(0);
  });
});

describe('other annexes and rules', () => {
  const firstWithCas = (annex: string) => pack.records.find((e: EuAnnexEntry) => e.annex === annex && e.cas.length && !e.blank);
  it('Annex II: any presence fails, a recorded justification is shown and never silently passes', () => {
    const e = firstWithCas('II');
    const f = annexCheck(rollOf({ [e.cas[0]]: 1e-7 }), { index }).find((x) => x.annex === 'II')!;
    expect(f.status).toBe('fail');
    expect(f.reason).toMatch(/any presence is a fail/);
    const j = annexCheck(rollOf({ [e.cas[0]]: 1e-7 }), { index, justifications: { [f.key]: 'impurity at 0.1 ppm, supplier CoA' } }).find((x) => x.annex === 'II')!;
    expect(j.status).toBe('justified');
    expect(j.reason).toMatch(/impurity at 0\.1 ppm/);
  });
  it('Annexes IV, V and VI: flagged "not expected in a perfume, check", limits not compared', () => {
    for (const [annex, word] of [['IV', 'colourant'], ['V', 'preservative'], ['VI', 'UV filter']] as const) {
      const e = pack.records.find((x: EuAnnexEntry) => x.annex === annex && x.cas.length && !x.blank && !pack.records.some((y: EuAnnexEntry) => y.annex !== annex && y.cas.includes(x.cas[0])));
      const f = annexCheck(rollOf({ [e.cas[0]]: 0.001 }), { index }).find((x) => x.annex === annex)!;
      expect(f.status, annex).toBe('not-expected-check');
      expect(f.reason, annex).toMatch(new RegExp(`${word}.*Not expected in a perfume`));
      expect(f.cap).toBeUndefined();
    }
  });
  it('substances absent from every annex give no finding', () => {
    expect(annexCheck(rollOf({ '24851-98-7': 0.02, '1205-17-0': 0.004 }), { index })).toEqual([]);
  });
  it('a match by EC is labelled with its lower confidence in the reason', () => {
    const r = annexCheck(rollOf({ '97-54-2': 0.0006 }), { index, identity: () => ({ ec: ['202-590-7'] }) });
    const f = r.find((x) => x.ref === '73')!;
    expect(f.status).toBe('fail');
    expect(f.confidence).toBe(0.9);
    expect(f.reason).toMatch(/Matched by ec, not by CAS: confidence 90 %/);
  });
});

describe('legal limit lookup for the IFRA and allergen tables', () => {
  it('gives the cap and the entry per CAS, label-only otherwise', () => {
    const findings = annexCheck(rollOf({ '97-54-1': 0.0006, '91-64-5': 0.001 }), { index });
    const lim = legalLimits(findings);
    expect(lim.get('97-54-1')).toMatchObject({ cap: 0.0002, entry: 'Annex III 73' });
    expect(lim.get('97-54-1')!.text).toBe('0.02 % (Annex III 73)');
    expect(lim.get('91-64-5')!.text).toMatch(/label only/);
  });
});

describe('golden formula against the full annexes', () => {
  const { lines } = parseFormula(readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8'));
  const cas: Record<string, string> = {
    'Iso E Super (IFF)': '54464-57-2', 'Hedione HC': '24851-98-7', 'Hedione (Firmenich)': '24851-98-7', Linalool: '78-70-6', 'Helional (IFF)': '1205-17-0',
    'Cashmeran (IFF)': '33704-61-9', Coumarin: '91-64-5', Isoeugenol: '97-54-1', 'Hexyl salicylate': '6259-76-3', Geraniol: '106-24-1', 'Total damascenone': '23696-85-7', Tonalid: '1506-02-1',
  };
  const lib: MaterialLibrary = Object.fromEntries(Object.entries(cas).map(([n, c]) => [n, { name: n, cas: c }]));
  const findings = annexCheck(rollup(computeFormula(lines, 0.15), lib), { index });
  it('only isoeugenol fails: 0.0604 % against 0.02 %', () => {
    const fails = findings.filter((f) => f.status === 'fail');
    expect(fails.map((f) => `${f.annex}-${f.ref}`)).toEqual(['III-73']);
    expect(fails[0].level * 100).toBeCloseTo(0.0604, 4);
    expect(fails[0].cap).toBeCloseTo(0.0002, 9);
  });
  it('nothing needs a decision or is flagged as unexpected in this identified part', () => {
    expect(findings.filter((f) => f.status === 'needs-decision' || f.status === 'not-expected-check')).toEqual([]);
  });
});
