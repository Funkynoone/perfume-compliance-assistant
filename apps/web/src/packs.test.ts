import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { diffIfraPacks, dryRunIfra, newMaterial, type IfraStandard } from '@pc/engine';
import { analyse, emptyProject, type Packs } from './analysis';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
const p = emptyProject();
p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
p.materials = [['Isoeugenol', '97-54-1'], ['Coumarin', '91-64-5'], ['Geraniol', '106-24-1'], ['Iso E Super (IFF)', '54464-57-2']].map(([n, c]) => newMaterial(n, 'single', { cas: c }));
const a = analyse(p, packs);

// Synthetic "52nd" candidate built from the real 51st pack: NOT real IFRA data.
const clone = (): IfraStandard[] => JSON.parse(JSON.stringify(packs.ifra.records));
const cand = clone().filter((s) => s.id !== 'IFRA_STD_037'); // drop geraniol
cand.find((s) => s.id === 'IFRA_STD_048')!.cat4Limit = 0.0005; // isoeugenol 0.11 % -> 0.05 %
cand.find((s) => s.id === 'IFRA_STD_023')!.cas.push('99-99-9');

describe('real pack against itself and a synthetic candidate', () => {
  it('the loaded pack diffs to nothing against itself and the dry run is empty', () => {
    const d = diffIfraPacks(packs.ifra.records, clone());
    expect(d.added.length + d.removed.length + d.changed.length).toBe(0);
    expect(d.unchanged).toBe(263);
    expect(dryRunIfra(a.roll, packs.ifra.records, clone())).toEqual([]);
  });
  it('shows the tightened isoeugenol limit as a new failure for this formula', () => {
    const rows = dryRunIfra(a.roll, packs.ifra.records, cand);
    const iso = rows.find((r) => r.id === 'IFRA_STD_048')!;
    expect(iso.kind).toBe('newly-failing');
    expect(iso.before!.status).toBe('pass');
    expect(iso.after!.limit).toBeCloseTo(0.0005);
    expect(rows[0].id).toBe('IFRA_STD_048'); // failures first
  });
  it('reports removed standards and CAS additions in the diff, and that geraniol no longer applies', () => {
    const d = diffIfraPacks(packs.ifra.records, cand);
    expect(d.removed.map((s) => s.id)).toEqual(['IFRA_STD_037']);
    expect(d.changed.map((c) => c.id).sort()).toEqual(['IFRA_STD_023', 'IFRA_STD_048']);
    expect(dryRunIfra(a.roll, packs.ifra.records, cand).find((r) => r.id === 'IFRA_STD_037')!.kind).toBe('no-longer-applies');
  });
});
