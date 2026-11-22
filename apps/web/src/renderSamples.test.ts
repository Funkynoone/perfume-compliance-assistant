import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { analyse, emptyProject, type Packs } from './analysis';
import { autoCreateEntries, makeDictionary } from './autoMatch';
import { buildAll } from './reports';
import { toDocxBuffer, toHtml } from './writers';

/** Writes the eight documents for the golden formula to the folder in SAMPLES_OUT (npm run docs:samples). Does nothing otherwise. */
const out = process.env.SAMPLES_OUT;
const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

describe.skipIf(!out)('sample documents', () => {
  it('renders the golden formula', async () => {
    const packs: Packs = {
      ifra: read('../../../packages/datapacks/out/ifra-51.json'),
      allergens: read('../../../packages/datapacks/out/allergens.json'),
      annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
      substances: read('../../../packages/datapacks/out/substances.json'),
      ncs: read('../../../packages/datapacks/out/ifra-ncs.json'),
    };
    const p = emptyProject();
    p.name = 'Golden formula';
    p.formulaText = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
    p.materials = autoCreateEntries(p, makeDictionary(packs));
    mkdirSync(out!, { recursive: true });
    const date = process.env.SAMPLES_DATE ?? new Date().toISOString().slice(0, 10);
    for (const d of await buildAll(analyse(p, packs), p, packs, date)) {
      writeFileSync(`${out}/${d.fileBase}.docx`, await toDocxBuffer(d));
      writeFileSync(`${out}/${d.fileBase}.html`, toHtml(d));
    }
  });
});
