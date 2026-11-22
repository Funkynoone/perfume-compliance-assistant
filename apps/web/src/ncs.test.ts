import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ncsCandidates, typicalConstituents } from '@pc/engine';
import { analyse, type Packs } from './analysis';
import { autoCreateEntries, confirmAll, makeDictionary } from './autoMatch';
import { emptyProject } from './analysis';
import { decisionPoints } from './review';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
  ncs: read('../../../packages/datapacks/out/ifra-ncs.json'),
};
const dict = makeDictionary(packs);

function golden() {
  const p = emptyProject();
  p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
  p.materials = confirmAll({ ...p, materials: autoCreateEntries(p, dict) });
  return p;
}

describe('IFRA typical levels in the web analysis', () => {
  it('are never applied by themselves: without the assessor choosing them nothing is listed', () => {
    expect(analyse(golden(), packs).typicalLevels).toEqual([]);
  });
  it('applied to Litsea cubeba, they are named in the analysis and the review decision text', () => {
    const p = golden();
    const m = p.materials.find((x) => /litsea/i.test(x.name))!;
    expect(m).toBeTruthy();
    const rec = ncsCandidates(m.name, packs.ncs!.ncs)[0].record;
    m.constituents = typicalConstituents(rec);
    m.typicalLevelsFrom = rec.name;
    const a = analyse(p, packs);
    expect(a.typicalLevels.join(' ')).toMatch(/Litsea cubeba oil/);
    expect(a.ifra.find((r) => r.id === 'IFRA_STD_021')!.level).toBeGreaterThan(0);
    const text = JSON.stringify(decisionPoints(a, p, packs));
    expect(text).toMatch(/typical levels/);
  });
});
