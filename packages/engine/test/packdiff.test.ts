import { describe, expect, it } from 'vitest';
import { computeFormula, diffIfraPacks, dryRunIfra, parseFormula, rollup, type IfraStandard, type MaterialLibrary } from '../src';

const std = (id: string, cas: string[], cat4: number | undefined, kinds: IfraStandard['kinds'] = ['Restriction']): IfraStandard => ({
  id, title: id, kinds, cas, cat4Limit: cat4, group: cas.length > 1, provenance: 'test',
});
const oldPack = [std('A', ['1-1-1'], 0.001), std('B', ['2-2-2'], 0.01), std('C', ['3-3-3'], 0.05), std('D', ['4-4-4'], 0.02)];

describe('pack diff', () => {
  it('identical packs have no changes', () => {
    const d = diffIfraPacks(oldPack, oldPack);
    expect(d).toMatchObject({ added: [], removed: [], changed: [], unchanged: 4 });
  });
  it('reports added, removed and changed standards', () => {
    const next = [std('A', ['1-1-1', '9-9-9'], 0.0005), std('B', ['2-2-2'], 0.01), std('C', ['3-3-3'], 0.05, ['Restriction', 'Specification']), std('E', ['5-5-5'], 0.01)];
    const d = diffIfraPacks(oldPack, next);
    expect(d.added.map((s) => s.id)).toEqual(['E']);
    expect(d.removed.map((s) => s.id)).toEqual(['D']);
    expect(d.unchanged).toBe(1);
    expect(d.changed.find((c) => c.id === 'A')!.changes.join(' | ')).toMatch(/Category 4 limit 0\.1 % to 0\.05 %.*CAS added: 9-9-9/);
    expect(d.changed.find((c) => c.id === 'C')!.changes[0]).toMatch(/type Restriction to Restriction \+ Specification/);
  });
});

describe('dry run on a formula', () => {
  // product fractions: A 0.0008, B 0.009, D 0.005, E 0.9852; C absent
  const { lines } = parseFormula('mA,1,0.0008\nmB,1,0.009\nmD,1,0.005\nmE,1,0.9852');
  const totals = computeFormula(lines, 1);
  const lib: MaterialLibrary = { mA: { name: 'mA', cas: '1-1-1' }, mB: { name: 'mB', cas: '2-2-2' }, mD: { name: 'mD', cas: '4-4-4' }, mE: { name: 'mE', cas: '5-5-5' } };
  const roll = rollup(totals, lib);
  const next = [std('A', ['1-1-1'], 0.0005), std('B', ['2-2-2'], 0.02), std('E', ['5-5-5'], 0.00001), std('C', ['3-3-3'], 0.05)];
  const rows = dryRunIfra(roll, oldPack, next);
  const kind = (id: string) => rows.find((r) => r.id === id)?.kind;
  it('flags a tightened limit that now fails', () => {
    expect(roll.byCas.get('1-1-1')!.level).toBeGreaterThan(0.0005); // sanity: A is above the new limit
    expect(kind('A')).toBe('newly-failing');
  });
  it('flags a standard that newly applies and one that no longer applies', () => {
    expect(kind('E')).toBe('newly-applies');
    expect(kind('D')).toBe('no-longer-applies');
  });
  it('flags a loosened limit as a limit change, not a failure', () => expect(kind('B')).toBe('limit-changed'));
  it('ignores standards for substances that are not in the formula', () => expect(kind('C')).toBeUndefined());
  it('lists failures first', () => expect(rows[0].kind).toBe('newly-failing'));
});
