// Usage: node src/build-allergens.ts   (after build-eu-annexes)
// Fragrance allergens = Annex III entries that carry the ingredient-list labelling clause
// "above 0,001 % in leave-on products / 0,01 % in rinse-off products". Declared by entry; group entries use the group name.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import type { EuAnnexEntry } from '@pc/engine';

const eu = JSON.parse(readFileSync(new URL('../out/eu-annexes.json', import.meta.url), 'utf8'));
const records = (eu.records as EuAnnexEntry[])
  .filter((e) => e.annex === 'III' && !e.blank && [...e.other, ...e.wording].join(' ').match(/0[,.]001\s*%\s*in leave-on/))
  .map((e) => {
    const text = [...e.other, ...e.wording].join(' ');
    const group = text.match(/indicated as [‘'"]([^’'"]+)[’'"]/);
    return {
      entry: e.refNumber,
      ref: e.ref,
      inci: (group ? group[1] : e.inci[0] ?? e.names[0]).replace(/[;\s]+$/, ''),
      group: !!group,
      cas: e.cas,
      capsPresent: e.maxConcentrations.length > 0,
      provenance: `${eu.regulation} ${eu.consolidationDate}, Annex III entry ${e.ref}`,
    };
  });
const body = JSON.stringify(records);
writeFileSync(
  new URL('../out/allergens.json', import.meta.url),
  JSON.stringify({ id: 'allergens', version: `annex-III-${eu.consolidationDate}`, sourceSha256: eu.sourceSha256, derivedFrom: 'eu-annexes', packSha256: createHash('sha256').update(body).digest('hex'), leaveOnThreshold: 0.00001, rinseOffThreshold: 0.0001, records }, null, 1),
);
console.log(`allergens: ${records.length} entries, ${records.reduce((a, r) => a + r.cas.length, 0)} CAS`);
