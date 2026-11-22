// Usage: node src/build-eu-annexes.ts [YYYYMMDD] [eng|nld]   (default 20260518 eng)
// With nld it reads the official Dutch language version and writes out/eu-annexes-nl.json (wording only), after checking that the
// Dutch version has exactly the same entries as the English pack.
// Downloads the consolidated Regulation (EC) No 1223/2009 for that date from the Publications Office
// (needs internet the first time), parses Annexes II to VI and writes out/eu-annexes.json.
// The build FAILS when the number of entries parsed in any annex differs from an independent scan of the markup.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ANNEXES, checkCounts, parseAnnex, sliceAnnexes } from './eu-annexes.ts';

const date = process.argv[2] ?? '20260518';
const lang = process.argv[3] === 'nld' ? 'nld' : 'eng';
const celex = `02009R1223-${date}`;
const sourceUrl = `http://publications.europa.eu/resource/celex/${celex}`;
const humanUrl = `https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:${celex}`;
const file = fileURLToPath(new URL(`../../../data-raw/eurlex/consolidated-${date}${lang === 'nld' ? '-nl' : ''}.xhtml`, import.meta.url));

if (!existsSync(file)) {
  const r = await fetch(sourceUrl, { headers: { Accept: 'application/xhtml+xml', 'Accept-Language': lang } });
  if (!r.ok) throw new Error(`download failed: HTTP ${r.status} for ${sourceUrl}`);
  mkdirSync(new URL('.', `file:///${file.replace(/\\/g, '/')}`), { recursive: true });
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}
const html = readFileSync(file, 'utf8');
const sha = createHash('sha256').update(readFileSync(file)).digest('hex');
const slices = sliceAnnexes(html);

let failed = false;
const counts: Record<string, unknown> = {};
const records = [];
console.log(`Regulation (EC) No 1223/2009, consolidated ${date}, sha256 ${sha.slice(0, 12)}`);
console.log('annex  parsed  scan  highest(parse/scan)  deletion rows  gaps in numbering');
for (const a of ANNEXES) {
  const parsed = parseAnnex(a, slices[a], humanUrl);
  const chk = checkCounts(parsed, slices[a]);
  console.log(`${a.padEnd(5)}  ${String(chk.parsed).padStart(6)}  ${String(chk.raw).padStart(4)}  ${String(chk.highestParsed).padStart(8)}/${String(chk.highestRaw).padEnd(8)} ${String(parsed.deletionMarkers).padStart(8)}      ${chk.gaps.length} (${chk.gaps.slice(0, 12).join(',')}${chk.gaps.length > 12 ? ',...' : ''})`);
  if (!chk.ok) {
    // The Dutch text of Annex II prints entry 1598 as 1597 and shows 1033 differently. Annex II has no wording column and is not needed for
    // labels, so for Dutch only Annexes III to VI are strict; Annex II is left out of the Dutch pack and the problem is reported.
    if (lang === 'nld' && a === 'II') { for (const p of chk.problems) console.warn(`  NOTE (Dutch Annex II, left out of the Dutch pack): ${p}`); }
    else { failed = true; for (const p of chk.problems) console.error(`  MISMATCH in Annex ${a}: ${p}`); }
  }
  counts[a] = { entries: chk.parsed, blank: parsed.entries.filter((e) => e.blank).length, highestReference: chk.highestParsed, gapsInNumbering: chk.gaps, deletionRows: parsed.deletionMarkers };
  records.push(...parsed.entries);
}
if (failed) { console.error('Build failed: entry counts do not match the independent scan.'); process.exit(1); }

mkdirSync(new URL('../out/', import.meta.url), { recursive: true });
if (lang === 'nld') {
  // the Dutch text must contain exactly the entries of the English pack, in every annex
  const en = JSON.parse(readFileSync(new URL('../out/eu-annexes.json', import.meta.url), 'utf8'));
  // the Dutch text prints 151a as "151 bis" and 373 in quotation marks; read both as the English reference
  const normRef = (r: string) => r.replace(/[“”„"']/g, '').replace(/\s*bis$/i, 'a').trim();
  const nlRecords = records.filter((r) => r.annex !== 'II').map((r) => ({ ...r, ref: normRef(r.ref) }));
  const enRecords = en.records.filter((r: { annex: string }) => r.annex !== 'II');
  const keys = (rs: { annex: string; ref: string }[]) => new Set(rs.map((r) => `${r.annex}-${r.ref}`));
  const a = keys(enRecords), b = keys(nlRecords);
  // the same reference must carry the same substance: CAS numbers have to agree entry by entry
  const enBy = new Map<string, { cas: string[] }>(enRecords.map((r: { annex: string; ref: string; cas: string[] }) => [`${r.annex}-${r.ref}`, r]));
  const casDiff = nlRecords.filter((r) => { const e = enBy.get(`${r.annex}-${r.ref}`); return e && [...e.cas].sort().join('|') !== [...r.cas].sort().join('|'); });
  if (casDiff.length) { console.error(`Dutch and English CAS numbers differ for: ${casDiff.map((r) => `${r.annex} ${r.ref}`).join(', ')}`); process.exit(1); }
  const onlyEn = [...a].filter((k) => !b.has(k)), onlyNl = [...b].filter((k) => !a.has(k));
  if (onlyEn.length || onlyNl.length) { console.error(`Dutch and English entries differ. Only English: ${onlyEn.join(', ') || 'none'}; only Dutch: ${onlyNl.join(', ') || 'none'}`); process.exit(1); }
  // only what the labels need: the 'Other' column and the wording of conditions of use and warnings (official Dutch text)
  const slim = nlRecords.filter((r) => r.wording.length || r.other.length).map((r) => ({ annex: r.annex, ref: r.ref, name: r.names[0] ?? '', other: r.other, wording: r.wording }));
  writeFileSync(new URL('../out/eu-annexes-nl.json', import.meta.url), JSON.stringify({ id: 'eu-annexes-nl', language: 'nl', celex, consolidationDate: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`, sourceUrl, retrieved: new Date().toISOString().slice(0, 10), sourceSha256: sha, records: slim }));
  console.log(`eu-annexes-nl: ${slim.length} entries with wording or an Other column (of ${nlRecords.length} in Annexes III to VI, same references and CAS numbers as the English pack)`);
  process.exit(0);
}
const pack = {
  id: 'eu-annexes',
  version: `consolidated-${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`,
  regulation: 'Regulation (EC) No 1223/2009, consolidated version',
  celex, consolidationDate: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`,
  sourceUrl, humanUrl, retrieved: new Date().toISOString().slice(0, 10), sourceSha256: sha,
  complete: true, counts, records,
};
writeFileSync(new URL('../out/eu-annexes.json', import.meta.url), JSON.stringify(pack));
console.log(`eu-annexes: ${records.length} entries written (all annex counts verified)`);
