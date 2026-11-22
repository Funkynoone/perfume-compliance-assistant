// TEST ONLY: node src/build-fake52.ts
// Builds a made-up 52nd Amendment candidate pack (version "52-FAKE-TEST") from the real 51st overview, for the swap dry run.
// Output: data-raw/ifra52-FAKE/overview.xlsx and out/ifra-52-FAKE-TEST.json. Never copy it into the loaded packs.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeFakeAmendment } from './fake-amendment.ts';
import { parseIfraOverview } from './ifra.ts';

const src = fileURLToPath(new URL('../../../data-raw/ifra/overview.xlsx', import.meta.url));
const dir = fileURLToPath(new URL('../../../data-raw/ifra52-FAKE/', import.meta.url));
const xlsx = `${dir}overview.xlsx`;
const out = fileURLToPath(new URL('../out/ifra-52-FAKE-TEST.json', import.meta.url));
mkdirSync(dir, { recursive: true });
const edits = await makeFakeAmendment(src, xlsx);
const records = await parseIfraOverview(xlsx);
const sha = createHash('sha256').update(readFileSync(xlsx)).digest('hex');
writeFileSync(out, JSON.stringify({ id: 'ifra', version: '52-FAKE-TEST', sourceSha256: sha, retrieved: new Date().toISOString().slice(0, 10), records }, null, 1));
console.log(`ifra-52-FAKE-TEST: ${records.length} standards -> ${out}\n${edits.map((e) => `  ${e.id}: ${e.note}`).join('\n')}`);
