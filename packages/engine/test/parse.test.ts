import { describe, expect, it } from 'vitest';
import { isHeaderRow, parseFormula } from '../src';

describe('header row of a pasted formula', () => {
  const data = 'Linalool\t100%\t1.000g\nCoumarin\t10%\t0.500g';
  it('a first row of column titles is ignored without a warning, in every delimiter', () => {
    for (const [head, nl] of [['Material\tDilution\tWeight', data], ['Material;Dilution;Weight (g)', data.replace(/\t/g, ';')], ['Material,Dilution,Weight', data.replace(/\t/g, ',')], ['Ingredient\tDilution %\tWeight (g)\tRelative\tAbsolute', data], ['Name\tStrength\tAmount', data], ['Material\t% w/w\tg', data]] as const) {
      const r = parseFormula(`${head}\n${nl}`);
      expect(r.lines.map((l) => l.name), head).toEqual(['Linalool', 'Coumarin']);
      expect(r.rejected, head).toEqual([]);
    }
  });
  it('rows that are neither a header nor valid data are still reported', () => {
    const r = parseFormula(`Material\tDilution\tWeight\n${data}\nMystery row without numbers\nLinalool\t100%\t0\nTOTAL\t\t1.5`);
    expect(r.lines).toHaveLength(2);
    expect(r.rejected).toEqual(['Mystery row without numbers', 'Linalool\t100%\t0']);
  });
  it('only the first row can be a header, and a data row is never taken for one', () => {
    expect(parseFormula(`${data}\nMaterial\tDilution\tWeight`).rejected).toEqual(['Material\tDilution\tWeight']);
    expect(parseFormula('Material\t100%\t1 g').lines).toHaveLength(1); // a material that is called "Material"
    expect(isHeaderRow(['Linalool', '100%', '1'])).toBe(false);
    expect(isHeaderRow(['Material', 'Dilution', 'Weight'])).toBe(true);
    expect(isHeaderRow(['Mystery', 'unknown', 'row'])).toBe(false);
    expect(isHeaderRow(['Material'])).toBe(false);
  });
});
