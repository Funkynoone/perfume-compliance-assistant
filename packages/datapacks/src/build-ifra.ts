// Usage: node src/build-ifra.ts [overview.xlsx] [version label] [output json]
// Defaults build the 51st Amendment pack. For a later amendment, download its Standards Overview
// XLSX into a new folder under data-raw/ and pass its path, e.g.
//   node src/build-ifra.ts ../../data-raw/ifra52/overview.xlsx 52 out/ifra-52-candidate.json
// The candidate can then be loaded in the app under "Data packs" for a diff and a dry run.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseIfraOverview } from './ifra.ts';

const src = process.argv[2] ?? fileURLToPath(new URL('../../../data-raw/ifra/overview.xlsx', import.meta.url));
const version = process.argv[3] ?? '51';
const out = process.argv[4] ?? fileURLToPath(new URL(`../out/ifra-${version}.json`, import.meta.url));
const standards = await parseIfraOverview(src);
const hash = createHash('sha256').update(readFileSync(src)).digest('hex');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ id: 'ifra', version, sourceSha256: hash, retrieved: new Date().toISOString().slice(0, 10), records: standards }, null, 1));
console.log(`ifra-${version}: ${standards.length} standards, sha256 ${hash.slice(0, 12)} -> ${out}`);
