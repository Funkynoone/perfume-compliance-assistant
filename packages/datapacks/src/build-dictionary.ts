// Usage: node src/build-dictionary.ts   (after build-ifra, allergens and resolve-aliases)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSubstances, type AliasRow } from './dictionary.ts';

const read = (u: string) => JSON.parse(readFileSync(new URL(u, import.meta.url), 'utf8'));
const ifra = read('../out/ifra-51.json');
const allergens = read('../out/allergens.json');
const annexes = read('../out/eu-annexes.json');
const aliases = read('../seed/aliases.json');
const supplier = read('../seed/supplier-aliases.json');

const entries = buildSubstances(ifra.records, allergens.records, annexes.records, [...aliases.rows, ...supplier.rows] as AliasRow[]);
const body = JSON.stringify(entries);
const sha = createHash('sha256').update(body).digest('hex');
writeFileSync(
  new URL('../out/substances.json', import.meta.url),
  JSON.stringify({ id: 'substances', version: `ifra${ifra.version}+${allergens.version}+aliases${aliases.retrieved}+annexes${annexes.consolidationDate}+supplier${supplier.rows.length}`, sha256: sha, built: new Date().toISOString().slice(0, 10), counts: Object.fromEntries([...new Set(entries.map((e) => e.status))].map((s) => [s, entries.filter((e) => e.status === s).length])), records: entries }, null, 0),
);
console.log(`substances: ${entries.length} entries`, Object.fromEntries([...new Set(entries.map((e) => e.status))].map((s) => [s, entries.filter((e) => e.status === s).length])));
