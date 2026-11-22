// Usage: node src/resolve-aliases.ts   (needs internet; build-time only, never run by the app)
// Reads seed/alias-candidates.json, asks PubChem which CAS numbers it lists for each looked-up name,
// and writes seed/aliases.json. A CAS hint ('expect') is stored only if PubChem lists it.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isValidCasChecksum } from './cas.ts';

interface Cand { names: string[]; lookup?: string; expect?: string[]; mustInclude?: string; type?: string; note?: string }
const dir = new URL('../seed/', import.meta.url);
const cands: Cand[] = JSON.parse(readFileSync(new URL('alias-candidates.json', dir), 'utf8')).candidates;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const today = new Date().toISOString().slice(0, 10);

async function pubchemCas(name: string): Promise<{ cid?: number; cas: string[]; title?: string; syn?: string[]; error?: string }> {
  const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/synonyms/JSON`;
  const r = await fetch(url);
  if (!r.ok) return { cas: [], error: `PubChem HTTP ${r.status}` };
  const j: any = await r.json();
  const info = j.InformationList?.Information?.[0];
  if (!info) return { cas: [], error: 'no record' };
  const syn: string[] = info.Synonym ?? [];
  const cas = syn.filter((s) => /^\d{2,7}-\d{2}-\d$/.test(s) && isValidCasChecksum(s));
  return { cid: info.CID, cas: [...new Set(cas)], title: syn[0], syn };
}

const rows: unknown[] = [];
const unresolved: string[] = [];
for (const c of cands) {
  if (!c.lookup) {
    rows.push({ names: c.names, type: c.type ?? 'natural', cas: [], status: 'no-cas-by-design', source: 'curated: natural or base material, identity only, constituents unknown', verifiedOn: today, note: c.note });
    continue;
  }
  const hit = await pubchemCas(c.lookup);
  await sleep(350);
  if (hit.error || hit.cas.length === 0) {
    unresolved.push(`${c.names[0]} (${hit.error ?? 'record has no CAS synonym'})`);
    continue;
  }
  if (c.mustInclude && !hit.syn?.some((x) => x.toLowerCase().includes(c.mustInclude!.toLowerCase()))) {
    unresolved.push(`${c.names[0]}: PubChem record does not list "${c.mustInclude}", dropped`);
    continue;
  }
  let cas: string[];
  let status: string;
  if (c.expect) {
    const ok = c.expect.filter((e) => hit.cas.includes(e));
    if (ok.length === 0) {
      unresolved.push(`${c.names[0]}: hint ${c.expect.join('/')} not listed by PubChem (PubChem lists ${hit.cas.slice(0, 4).join(', ')}), dropped`);
      continue;
    }
    cas = ok;
    status = 'verified-pubchem';
  } else {
    cas = hit.cas.slice(0, 1); // first valid CAS in PubChem's synonym order; others are not stored
    status = 'pubchem-name-match';
  }
  rows.push({ names: c.names, type: c.type ?? 'single', cas, canonical: hit.title, status, source: `PubChem CID ${hit.cid}, lookup "${c.lookup}"${c.mustInclude ? ` (record lists "${c.mustInclude}")` : ''}`, pubchemOtherCas: hit.cas.filter((x) => !cas.includes(x)).slice(0, 5), verifiedOn: today, note: c.note });
  console.log(status.padEnd(18), c.names[0], cas.join(', '));
}
writeFileSync(new URL('aliases.json', dir), JSON.stringify({ id: 'aliases', retrieved: today, rows }, null, 1));
console.log(`\n${rows.length} rows written. Unresolved (${unresolved.length}):\n- ${unresolved.join('\n- ')}`);
void fileURLToPath;
