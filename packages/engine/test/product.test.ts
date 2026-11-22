import { describe, expect, it } from 'vitest';
import {
  ENDPOINTS, emptyProduct, hashableProduct, isUseRecorded, cellOf, cellProblem, compositionCheck, durabilityRecorded, effectProblems, effectsByYear, effectsSince, emptyUse, matrixSummary, microNeeds,
  microRecorded, normaliseProduct, requiredDocs, resolveSection, stabilityMatch, stabilityRecorded, unavoidabilityComplete,
  type ProductIngredient, type UndesirableEffect,
} from '../src';

const ing = (name: string, percent: number | undefined, func = 'solvent'): ProductIngredient => ({ id: name, name, kind: 'other', func, percent });

describe('composition of the finished product (Decision 3.1)', () => {
  it('the concentrate and the other ingredients must add up to 100 % w/w', () => {
    const ok = compositionCheck([ing('Denatured ethanol', 80), ing('Water', 5)], 0.15);
    expect(ok.total).toBeCloseTo(100, 9);
    expect(ok.ok).toBe(true);
    const bad = compositionCheck([ing('Denatured ethanol', 80), ing('Water', 10)], 0.15);
    expect(bad.ok).toBe(false);
    expect(bad.problems.join()).toMatch(/105\.00 % w\/w, not 100 %/);
  });
  it('an ingredient without a function or a percentage is reported, and no total is computed', () => {
    const r = compositionCheck([ing('Water', undefined, '')], 0.15);
    expect(r.total).toBeUndefined();
    expect(r.problems.join()).toMatch(/no function/);
    expect(r.problems.join()).toMatch(/no percentage/);
    expect(compositionCheck([], 0.15).problems[0]).toMatch(/No other ingredient/);
  });
});

describe('stability: the tested formula must be the marketed one (Decision 3.2.3 (1))', () => {
  const s = { checkpoints: [{ id: 'c', label: '3 months', date: '2026-10-01', result: 'no change' }], durability: {}, conditions: '40 C', duration: '3 months', containers: 'glass and final pack', formulaVersion: 2, formulaHash: 'abc' };
  it('compares the version hash and the unsaved edits', () => {
    expect(stabilityMatch({ checkpoints: [], durability: {} }, { number: 2, hash: 'abc', unsavedEdits: false })).toBe('no-study');
    expect(stabilityMatch({ ...s, formulaVersion: undefined, formulaHash: undefined }, { number: 2, hash: 'abc', unsavedEdits: false })).toBe('no-version');
    expect(stabilityMatch(s, { number: 2, hash: 'abc', unsavedEdits: false })).toBe('same');
    expect(stabilityMatch(s, { number: 3, hash: 'def', unsavedEdits: false })).toBe('different-formula');
    expect(stabilityMatch(s, { number: 2, hash: 'abc', unsavedEdits: true })).toBe('unsaved-edits');
  });
  it('a record is complete only with conditions, duration, containers, a result and a linked version; durability needs a choice, a value and a justification', () => {
    expect(stabilityRecorded(s)).toBe(true);
    expect(stabilityRecorded({ ...s, containers: '' })).toBe(false);
    expect(stabilityRecorded({ ...s, formulaHash: undefined })).toBe(false);
    expect(durabilityRecorded({ ...s, durability: { choice: 'minimum-durability', value: '36 months' } })).toBe(false);
    expect(durabilityRecorded({ ...s, durability: { choice: 'pao', value: '12M', justification: 'x' } })).toBe(true);
  });
});

describe('microbiological quality (Decision 3.3.2, NoG Appendix 9)', () => {
  it('above 20 % ethanol the low-risk category needs no challenge test and no finished-product tests, only a justification', () => {
    const m = { category: 'low-risk' as const, finishedProductResults: [], justification: 'ethanol 80 % w/w' };
    expect(microNeeds(m, 80)).toMatchObject({ challengeTest: false, finishedProductTests: false, ethanolAbove20: true });
    expect(microNeeds(m, 80).categoryMismatch).toBeUndefined();
    expect(microRecorded(m, 80)).toBe(true);
    expect(microRecorded({ ...m, justification: '' }, 80)).toBe(false);
  });
  it('at 20 % or lower the alcohol example does not apply, and the other category needs the challenge test and the results', () => {
    expect(microNeeds({ category: 'low-risk', finishedProductResults: [] }, 20).categoryMismatch).toMatch(/does not apply/);
    expect(microNeeds({ category: 'low-risk', finishedProductResults: [] }, undefined).categoryMismatch).toMatch(/not recorded/);
    const other = { category: 'other' as const, justification: 'j', finishedProductResults: [] };
    expect(microNeeds(other, 15)).toMatchObject({ challengeTest: true, finishedProductTests: true });
    expect(microRecorded(other, 15)).toBe(false);
    expect(microRecorded({ ...other, challengeTest: 'passed', finishedProductResults: [{ id: 'r', organism: 'Escherichia coli', result: 'absent', date: '2026-10-01' }] }, 15)).toBe(true);
  });
});

describe('toxicological profile matrix (Decision 3.8.2)', () => {
  it('has the endpoints exactly as printed, in order', () => {
    expect(ENDPOINTS.map((e) => e.label)).toEqual([
      'acute toxicity via relevant routes of exposure', 'irritation and corrosivity', 'skin irritation and skin corrosivity', 'mucous membrane irritation (eye irritation)', 'skin sensitisation',
      'dermal/percutaneous absorption', 'repeated dose toxicity (normally 28- or 90-day studies)', 'mutagenicity/genotoxicity', 'carcinogenicity', 'reproduction toxicity', 'toxicokinetics (ADME studies)', 'photo-induced toxicity',
    ]);
  });
  it('a cell needs its source, justification or standard and certificate; an incomplete cell counts as missing', () => {
    expect(cellProblem({ state: 'data' })).toMatch(/source/);
    expect(cellProblem({ state: 'not-relevant', justification: ' ' })).toMatch(/justification/);
    expect(cellProblem({ state: 'ifra', ifraStandard: 'IFRA 48' })).toMatch(/certificate/);
    expect(cellProblem({ state: 'ifra', ifraStandard: 'IFRA 48', certificateLink: 'https://x' })).toBeUndefined();
    const m = { '78-70-6': { e1: { state: 'data' as const, source: 'dossier p.3' }, e2: { state: 'not-relevant' as const }, e3: { state: 'ifra' as const, ifraStandard: 's', certificateLink: 'l' } } };
    expect(cellOf(m, '78-70-6', 'e9').state).toBe('missing');
    expect(matrixSummary(['78-70-6'], m)).toEqual({ cells: 12, data: 1, notRelevant: 0, ifra: 1, missing: 10 });
  });
});

describe('undesirable effects (Decision 3.9)', () => {
  const e = (date: string, serious = false, addedOn = date): UndesirableEffect => ({ id: date, date, description: 'rash', causality: 'likely', serious, addedOn, ...(serious ? { notifiedOn: date } : {}) });
  it('counts per year and flags entries made after the review was frozen', () => {
    const list = [e('2026-03-01'), e('2026-05-01', true), e('2027-01-10')];
    expect(effectsByYear(list)).toEqual([{ year: '2026', total: 2, serious: 1 }, { year: '2027', total: 1, serious: 0 }]);
    expect(effectsSince(list, '2026-06-01').map((x) => x.date)).toEqual(['2027-01-10']);
    expect(effectsSince(list, undefined)).toEqual([]);
  });
  it('requires a date, a description, a causality, and for a serious effect the notification date', () => {
    expect(effectProblems({}).length).toBe(3);
    expect(effectProblems({ date: '2026-01-01', description: 'x', causality: 'unlikely', serious: true })[0]).toMatch(/Article 23/);
    expect(effectProblems({ date: '2026-01-01', description: 'x', causality: 'unlikely', serious: true, notifiedOn: '2026-01-02' })).toEqual([]);
  });
});

describe('records and sections', () => {
  it('a section is provided, justified only with a written justification, or missing', () => {
    const p = { ...emptyProduct(), notRelevant: { A3: 'ethanol above 20 %' } };
    expect(resolveSection('A3', true, p).state).toBe('provided');
    expect(resolveSection('A3', false, p)).toEqual({ state: 'justified', justification: 'ethanol above 20 %' });
    expect(resolveSection('A2', false, p).state).toBe('missing');
    expect(resolveSection('A3', false, { ...p, notRelevant: { A3: '  ' } }).state).toBe('missing');
  });
  it('the hashable part leaves out the undesirable effects log and the free notes only', () => {
    const p = { ...emptyProduct(), notes: 'x', effects: { entries: [{ id: '1', date: '2026-01-01', description: 'd', causality: 'likely' as const, serious: false, addedOn: '2026-01-01' }] } };
    const h = hashableProduct(p);
    expect(h).not.toHaveProperty('effects');
    expect(h).not.toHaveProperty('notes');
    expect(h).toHaveProperty('ingredients');
    expect(h).toHaveProperty('stability');
  });
  it('an older project without a product record gets an empty one', () => {
    expect(normaliseProduct(undefined)).toEqual(emptyProduct());
    expect(normaliseProduct({ ethanolPercent: 80 }).ethanolPercent).toBe(80);
    expect(normaliseProduct({ stability: { checkpoints: undefined as never, durability: undefined as never } }).stability.checkpoints).toEqual([]);
  });
  it('use needs the intended use, the foreseeable use, every misuse with a warning, and every condition', () => {
    expect(isUseRecorded(emptyUse())).toBe(false);
  });
  it('unavoidability needs the evidence and the ALARA statement', () => {
    expect(unavoidabilityComplete({ evidence: 'supplier statement', alara: '' })).toBe(false);
    expect(unavoidabilityComplete({ evidence: 'e', alara: 'a' })).toBe(true);
  });
  it('a fragrance compound needs the supplier safety assessment; a natural or a single material does not', () => {
    expect(requiredDocs('mixture')).toContain('FRAGRANCE_ASSESSMENT');
    expect(requiredDocs('base')).toContain('FRAGRANCE_ASSESSMENT');
    expect(requiredDocs('natural')).not.toContain('FRAGRANCE_ASSESSMENT');
    expect(requiredDocs('single')).not.toContain('FRAGRANCE_ASSESSMENT');
    expect(requiredDocs('mixture')).not.toContain('PACKAGING_DECL');
  });
});
