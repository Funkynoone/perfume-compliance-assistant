import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  applyCandidate, autoIdentify, buildDictionary, confirmIdentity, isProvisional, isValidCas, matchName, normaliseForMatch, parseFormula, setManualCas,
} from '../src';

// built by `npm run data:build`; gitignored like the other packs
const pack = JSON.parse(readFileSync(new URL('../../datapacks/out/substances.json', import.meta.url), 'utf8'));
const dict = buildDictionary(pack.records);
const { lines } = parseFormula(readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8'));

describe('CAS checksum', () => {
  it('accepts valid and rejects invalid numbers', () => {
    for (const c of ['78-70-6', '97-54-1', '54464-57-2', '24851-98-7', '1205-17-0']) expect(isValidCas(c), c).toBe(true);
    for (const c of ['78-70-7', '97-54-2', '7870-6', '78-70', 'abc-de-f', '']) expect(isValidCas(c), c).toBe(false);
  });
  it('an invalid CAS in the text is rejected and reported, the name still matches', () => {
    const r = matchName('Linalool 78-70-7', dict);
    expect(r.rejectedCas).toEqual(['78-70-7']);
    expect(r.best?.entry.cas).toBe('78-70-6');
  });
  it('a lone invalid CAS gives no match with a reason', () => {
    const r = matchName('78-70-7', dict);
    expect(r.decision).toBe('none');
    expect(r.reason).toMatch(/checksum/);
  });
  it('a valid CAS in the text wins', () => {
    const r = matchName('Some odd name 97-54-1', dict);
    expect(r.best).toMatchObject({ via: 'cas-in-text', confidence: 1 });
    expect(r.best?.entry.cas).toBe('97-54-1');
  });
});

describe('normalisation', () => {
  it('drops supplier names, dilution notes, accents and case', () => {
    expect(normaliseForMatch('Iso E Super (IFF)')).toBe('iso e super');
    expect(normaliseForMatch('Hedione (Firmenich)')).toBe('hedione');
    expect(normaliseForMatch('Isoeugenol 10% in DPG')).toBe('isoeugenol');
    expect(normaliseForMatch('Crème Test')).toBe('creme test');
  });
  it('level 2 drops stereo descriptors and Greek letters become words', () => {
    expect(normaliseForMatch('(Z)-3-Hexen-1-ol', 2)).toBe('3 hexen 1 ol');
    expect(normaliseForMatch('(+)-Nootkatone', 2)).toBe('nootkatone');
    expect(normaliseForMatch('α-Isomethyl ionone', 1)).toBe('alpha isomethyl ionone');
  });
});

describe('aliases', () => {
  const cas = (n: string) => matchName(n, dict).best?.entry.cas;
  it('trade names resolve to the verified CAS', () => {
    expect(cas('Hedione HC')).toBe('24851-98-7');
    expect(cas('Hedione (Firmenich)')).toBe('24851-98-7');
    expect(cas('Iso E Super (IFF)')).toBe('54464-57-2');
    expect(cas('Helional (IFF)')).toBe('1205-17-0');
    expect(cas('Cashmeran (IFF)')).toBe('33704-61-9');
    expect(cas('Tonalid')).toBe('1506-02-1');
    expect(cas('Heliotropin')).toBe('120-57-0');
    expect(cas('Herbanate (Givaudan)')).toBe('116044-44-1'); // official IFRA commercial name
  });
  it('stereo and style variants', () => {
    expect(cas('(Z)-3-Hexen-1-ol')).toBe('928-96-1');
    expect(cas('cis-3-Hexenol')).toBe('928-96-1');
    expect(cas('(Z)-3-Hexen-1-yl salicylate')).toBe('65405-77-8');
    expect(cas('Gamma-undecalactone (aldehyde C-14)')).toBe('104-67-6');
    expect(cas('gamma-Octalactone')).toBe('104-50-7');
    expect(cas('(+)-Nootkatone')).toBe('4674-50-4');
  });
  it('Iso E Super is a mixture: main CAS plus related CAS, with the limits note', () => {
    const e = matchName('Iso E Super', dict).best!.entry;
    expect(e.cas).toBe('54464-57-2');
    expect(e.relatedCas).toEqual(expect.arrayContaining(['54464-59-4', '68155-66-8', '68155-67-9']));
    expect(e.limitsNote).toMatch(/IFRA 068/);
    expect(e.limitsNote).toMatch(/allergen entry 344/);
  });
  it('Isoraldeine 95 resolves to alpha-isomethyl ionone 127-51-5 because the Givaudan product data the owner supplied says so, although IFRA lists the name under the whole methyl ionone group', () => {
    const r = matchName('Isoraldeine 95 (Giv) Methyl ionone', dict);
    expect(r.decision).toBe('auto');
    expect(r.best?.entry.cas).toBe('127-51-5');
    expect(r.best?.entry.status).toBe('supplier-document');
    expect(r.best?.entry.limitsNote).toMatch(/IFRA 063.*whole group/);
    expect(matchName('Isoraldeine 95', dict).best?.entry.cas).toBe('127-51-5');
  });
  it('Ambrettolide follows the supplier product data (item 23149, CAS 28645-51-4), not the CAS PubChem uses for that name (123-69-3)', () => {
    const r = matchName('Ambrettolide', dict);
    expect(r.decision).toBe('auto');
    expect(r.best?.entry.cas).toBe('28645-51-4');
    expect(r.best?.entry.status).toBe('supplier-document');
    expect(r.best?.entry.note).toMatch(/123-69-3/);
    expect(dict.byCas.get('123-69-3')).toBeUndefined();
  });
  it('every alias row has a source and a status', () => {
    for (const e of pack.records) {
      expect(e.sources.length, e.canonical).toBeGreaterThan(0);
      expect(['supplier-document', 'owner-stated', 'verified-pubchem', 'public-web-source', 'official-list', 'pubchem-name-match', 'no-cas-by-design']).toContain(e.status);
      // CAS printed in the official lists may fail the checksum (a typo in the source); curated rows never may
      if (e.status !== 'official-list') for (const c of [e.cas, ...e.relatedCas].filter(Boolean)) expect(isValidCas(c), `${e.canonical} ${c}`).toBe(true);
    }
  });
});

describe('official lists', () => {
  it('the only official CAS numbers failing the checksum are known typos in the source text', () => {
    const bad = pack.records.filter((e: { status: string; cas: string | null; relatedCas: string[] }) => e.status === 'official-list').flatMap((e: { cas: string | null; relatedCas: string[] }) => [e.cas, ...e.relatedCas]).filter((c: string | null) => c && !isValidCas(c));
    expect([...new Set(bad)]).toEqual(['542-56-2']); // Annex II entry 1137 (isobutyl nitrite) prints 542-56-2
  });
});

describe('wrong but close names must not auto-match', () => {
  it.each([
    ['Geranyl acetone', 'Geranyl Acetate'],
    ['Linalyl acetat', 'Linalyl Acetate'],
    ['Cassis base 345A', 'Cassis base 345B'],
    ['Coumarine X', 'Coumarin'],
  ])('%s', (text) => {
    const r = matchName(text, dict);
    expect(r.decision).not.toBe('auto');
    if (r.best) expect(r.best.confidence).toBeLessThan(0.9);
  });
  it('trade names found only by a PubChem name search are never automatic', () => {
    // the real rows of that kind were replaced by stronger sources (Prompt 12), so the rule is tested on a made-up entry
    const weak = buildDictionary([{ id: '78-70-6', canonical: 'Linalool', cas: '78-70-6', relatedCas: [], names: ['Fantasy trade name X'], type: 'single', status: 'pubchem-name-match', sources: ['PubChem name search'] }]);
    expect(matchName('Fantasy trade name X', weak).decision).toBe('pick');
    expect(matchName('Fantasy trade name X', weak).reason).toMatch(/weak source/);
  });
  it('trade names with a public web source or a supplier named by the owner are automatic, and unverified', () => {
    for (const n of ['Romandolide (Firmenich)', 'Pamplefleur (IFF)', 'Stemone (Givaudan)', 'Jasmolactone', 'Applelide (IFF)', 'Clearwood (Firmenich)', 'Pharaone (Givaudan)', 'Ambrostar (Symrise)']) {
      const r = matchName(n, dict);
      expect(r.decision, n).toBe('auto');
      expect(['public-web-source', 'owner-stated'], n).toContain(r.best!.entry.status);
      expect(autoIdentify(n, dict).verification, n).toBeUndefined();
    }
  });
});

describe('naturals and bases', () => {
  it('are identified but carry no CAS and no constituents', () => {
    for (const [n, type] of [['Vetiver oil Haiti', 'natural'], ['Litsea cubeba fruit oil', 'natural'], ['Coriander seed oil', 'natural'], ['Elemi resinoid', 'natural'], ['Cassis base 345B', 'base']] as const) {
      const m = autoIdentify(n, dict);
      expect(m.type, n).toBe(type);
      expect(m.cas, n).toBeUndefined();
      expect(m.constituents, n).toEqual([]);
    }
  });
});

describe('identity workflow', () => {
  it('auto-matched is provisional until confirmed; manual CAS is checksum-checked', () => {
    let m = autoIdentify('Linalool', dict);
    expect(m.identity?.status).toBe('auto-matched');
    expect(isProvisional(m)).toBe(true);
    m = confirmIdentity(m);
    expect(m.identity?.status).toBe('confirmed');
    expect(isProvisional(m)).toBe(false);
    expect(setManualCas(m, '78-70-7').error).toMatch(/not a valid CAS/);
    const ok = setManualCas(m, '97-54-1');
    expect(ok.material.cas).toBe('97-54-1');
    expect(ok.material.identity?.status).toBe('manual');
  });
  it('a candidate pick counts as a confirmation', () => {
    const weak = buildDictionary([{ id: '78-70-6', canonical: 'Linalool', cas: '78-70-6', relatedCas: [], names: ['Fantasy trade name X'], type: 'single', status: 'pubchem-name-match', sources: ['PubChem name search'] }]);
    const m = autoIdentify('Fantasy trade name X', weak);
    expect(m.identity?.status).toBe('needs-pick');
    expect(isProvisional(m)).toBe(false); // no CAS yet: nothing rests on it, but it is not checked either
    const pick = m.identity!.candidates![0];
    const done = applyCandidate(m, pick, weak);
    expect(done.cas).toBe(pick.cas);
    expect(done.identity?.status).toBe('confirmed');
  });
  it('no match is recorded with a reason, not dropped', () => {
    const m = autoIdentify('Zzyzx basenote 99', dict);
    expect(m.identity?.status).toBe('no-match');
    expect(m.identity?.reason).toBeTruthy();
  });
});

describe('golden formula: nothing is silently dropped', () => {
  const results = lines.map((l) => ({ name: l.name, r: matchName(l.name, dict) }));
  it('every one of the 51 lines is resolved or listed as unresolved with a reason', () => {
    expect(results).toHaveLength(51);
    for (const { name, r } of results) {
      if (r.decision === 'none') expect(r.reason, name).toBeTruthy();
      else expect(r.best, name).toBeTruthy();
    }
  });
  it('nothing is left unresolved since the eight trade names got a CAS (Prompt 12)', () => {
    expect(results.filter((x) => x.r.decision === 'none').map((x) => x.name)).toEqual([]);
    expect(results.filter((x) => x.r.decision === 'pick').map((x) => x.name)).toEqual([]);
  });
  it('counts: 51 auto, none to pick, none unmatched', () => {
    const n = (d: string) => results.filter((x) => x.r.decision === d).length;
    expect({ auto: n('auto'), pick: n('pick'), none: n('none') }).toEqual({ auto: 51, pick: 0, none: 0 });
  });
});
