import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { diffIfraPacks, dryRunIfra, type IfraStandard } from '@pc/engine';
import { makeFakeAmendment, type FakeEdit } from '../../../packages/datapacks/src/fake-amendment';
import { parseIfraOverview } from '../../../packages/datapacks/src/ifra';
import { analyse, emptyProject, type Packs } from './analysis';
import { autoCreateEntries, makeDictionary } from './autoMatch';

/** Dry run of a data pack swap with a MADE-UP 52nd Amendment. The real one is expected in early 2027. */
const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};
let dir: string;
let candidate: IfraStandard[];
let edits: FakeEdit[];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ifra52-'));
  const out = join(dir, 'overview.xlsx');
  edits = await makeFakeAmendment(new URL('../../../data-raw/ifra/overview.xlsx', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1').replace(/%20/g, ' '), out);
  candidate = await parseIfraOverview(out);
}, 60000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('swap dry run with a made-up 52nd Amendment', () => {
  it('the importer reads the candidate file and every made-up edit shows up in the diff', () => {
    const d = diffIfraPacks(packs.ifra.records, candidate);
    expect(d.added.map((s) => s.id)).toEqual(['IFRA_STD_999']);
    expect(d.removed.map((s) => s.id)).toEqual(['IFRA_STD_068']);
    const byId = (id: string) => d.changed.find((c) => c.id === id)?.changes.join(' | ') ?? '';
    expect(byId('IFRA_STD_023')).toMatch(/Category 4 limit 1\.5 % to 0\.05 %/);
    expect(byId('IFRA_STD_063')).toMatch(/limit 30 % to 20 %/);
    expect(byId('IFRA_STD_042')).toMatch(/type Restriction to Restriction \+ Specification/);
    expect(d.changed).toHaveLength(3);
    expect(d.unchanged).toBe(packs.ifra.records.length - 1 - 3);
    expect(edits.map((e) => e.id).sort()).toEqual(['IFRA_STD_023', 'IFRA_STD_042', 'IFRA_STD_063', 'IFRA_STD_068', 'IFRA_STD_999']);
  });

  it('the dry run on the golden formula reports what would happen and changes nothing that is loaded', () => {
    const p = emptyProject();
    p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
    p.materials = autoCreateEntries(p, makeDictionary(packs));
    const a = analyse(p, packs);
    const before = JSON.stringify(packs.ifra.records);
    const rows = dryRunIfra(a.rollMax, packs.ifra.records, candidate);
    const kind = (id: string) => rows.find((r) => r.id === id)?.kind;
    expect(kind('IFRA_STD_023')).toBe('newly-failing'); // coumarin 0.1056 % against the made-up 0.05 %
    expect(kind('IFRA_STD_999')).toBe('newly-applies'); // linalool
    expect(kind('IFRA_STD_068')).toBe('no-longer-applies'); // OTNE
    expect(kind('IFRA_STD_063')).toBe('limit-changed');
    expect(rows[0].kind).toBe('newly-failing'); // worst news first
    expect(JSON.stringify(packs.ifra.records)).toBe(before);
    expect(packs.ifra.version).toBe('51');
  });
});
