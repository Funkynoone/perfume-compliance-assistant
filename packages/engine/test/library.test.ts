import { describe, expect, it } from 'vitest';
import {
  checkConstituents, computeFormula, isValidCas, libraryCompleteness, materialStatus, matchFormula, newMaterial,
  parseCompositionTable, parseFormula, rollup, supplierRequest, toRollupLibrary,
} from '../src';

describe('CAS validation', () => {
  it('accepts real check digits and rejects typos', () => {
    expect(isValidCas('97-54-1')).toBe(true);
    expect(isValidCas('78-70-6')).toBe(true);
    expect(isValidCas('97-54-2')).toBe(false);
    expect(isValidCas('9754-1')).toBe(false);
  });
});

describe('composition table', () => {
  it('parses a pasted certificate and rejects rows without CAS', () => {
    const r = parseCompositionTable('Citral\t5392-40-5\t41,5 %\nLinalool\t78-70-6\t2.1\nUnknown terpene\t\t3\nHeader\tCAS\t%');
    expect(r.constituents.map((c) => [c.cas, c.fraction])).toEqual([['5392-40-5', 0.415], ['78-70-6', 0.021]]);
    expect(r.rejected).toHaveLength(2);
  });
  it('merges duplicates, flags >100 % and incomplete sums', () => {
    const dup = checkConstituents([
      { cas: '78-70-6', fraction: 0.3, source: 'supplier' },
      { cas: '78-70-6', fraction: 0.2, source: 'estimated' },
    ]);
    expect(dup.merged).toHaveLength(1);
    expect(dup.merged[0].fraction).toBeCloseTo(0.5);
    expect(dup.issues.some((i) => i.message.includes('less') || i.message.includes('rest is unknown'))).toBe(true);
    const over = checkConstituents([{ cas: '78-70-6', fraction: 0.7, source: 'supplier' }, { cas: '97-54-1', fraction: 0.5, source: 'supplier' }]);
    expect(over.issues.some((i) => i.level === 'error')).toBe(true);
  });
});

describe('library to roll-up', () => {
  const lines = parseFormula('Litsea cubeba fruit oil,1,1.0\nLitsea Cubeba Oil,1,1.0\nLinalool,1,1.0\nMystery base,1,1.0').lines;
  const litsea = newMaterial('Litsea cubeba fruit oil', 'natural', { aliases: ['Litsea Cubeba Oil'] });
  litsea.constituents = parseCompositionTable('Citral,5392-40-5,70').constituents;
  const linalool = newMaterial('Linalool', 'single', { cas: '78-70-6' });

  it('matches by name and alias; unmatched stay unmatched', () => {
    const m = matchFormula(lines, [litsea, linalool]);
    expect(m.matched).toHaveLength(3);
    expect(m.unmatched.map((l) => l.name)).toEqual(['Mystery base']);
  });
  it('rolls constituents up and flags the incomplete natural', () => {
    const roll = rollup(computeFormula(lines, 0.15), toRollupLibrary(lines, [litsea, linalool]));
    expect(roll.incomplete).toContain('Litsea cubeba fruit oil');
    expect(roll.unidentified).toContain('Mystery base');
    expect(roll.byCas.get('5392-40-5')!.level).toBeCloseTo(2 * 0.7 * (0.15 / 4), 9);
  });
});

describe('supplier documents', () => {
  const a = newMaterial('Litsea cubeba fruit oil', 'natural', { supplier: 'Acme' });
  const b = newMaterial('Linalool', 'single', { cas: '78-70-6', supplier: 'Acme' });
  b.documents.find((d) => d.kind === 'SDS')!.status = 'received';
  b.documents.find((d) => d.kind === 'COA')!.status = 'requested';
  it('naturals need a composition, singles do not', () => {
    expect(materialStatus(a).missingDocs).toContain('COMPOSITION');
    expect(materialStatus(b).missingDocs).not.toContain('COMPOSITION');
    expect(materialStatus(b).missingDocs).not.toContain('SDS');
  });
  it('counts gaps and never calls a material without CAS complete', () => {
    expect(materialStatus(a).hasCas).toBe(false);
    expect(materialStatus(a).gaps).toBe(5 + 1 + 1);
    expect(libraryCompleteness([a, b]).naturalsWithoutConstituents).toEqual(['Litsea cubeba fruit oil']);
  });
  it('request mail lists only what is still missing and not yet requested', () => {
    const mail = supplierRequest('Acme', [a, b], { sender: 'Perfumer' })!;
    expect(mail).toContain('Litsea cubeba fruit oil');
    expect(mail).toMatch(/Linalool \(CAS 78-70-6\): IFRA certificate of conformity; Allergen declaration\n/);
    expect(mail).not.toMatch(/Linalool[^\n]*Certificate of analysis/);
    expect(supplierRequest('Acme', [], { sender: 'x' })).toBeNull();
  });
});
