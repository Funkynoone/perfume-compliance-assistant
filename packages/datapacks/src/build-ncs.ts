// Usage: node src/build-ncs.ts   (needs data-raw/ifra/annex-other-sources.xlsx, downloaded from the IFRA documentation page)
// Parses the IFRA "Annex on contributions from other sources" (51st Amendment): typical levels of IFRA-restricted constituents in natural
// complex substances (NCS), and the Schiff bases whose restricted aldehyde counts. Written to out/ifra-ncs.json.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { isValidCasChecksum } from './cas.ts';

const src = fileURLToPath(new URL('../../../data-raw/ifra/annex-other-sources.xlsx', import.meta.url));
const wb = new ExcelJS.Workbook();
await wb.xlsx.readFile(src);
const cell = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'object' && 'result' in (v as object) ? String((v as { result: unknown }).result) : String(v)).trim();
const cas = (s: string) => (s.match(/\d{2,7}-\d{2}-\d/g) ?? []);

// ---- natural complex substances ----
const nat = wb.getWorksheet('Natural contributions')!;
let headerRow = 0;
nat.eachRow((row, n) => { if (!headerRow && cell(row.getCell(1).value) === 'IFRA Amendment (review)') headerRow = n; });
if (!headerRow) throw new Error('header row of the Natural contributions sheet not found');
interface Ncs { name: string; botanical: string; category: string; rifmId: string; principalCas: string[]; otherCas: string[]; constituents: { cas: string; name: string; percent: number; amendment: string }[] }
const byKey = new Map<string, Ncs>();
const skipped: string[] = [];
nat.eachRow((row, n) => {
  if (n <= headerRow) return;
  const name = cell(row.getCell(6).value);
  if (!name) return;
  const key = `${name}|${cell(row.getCell(2).value)}|${cell(row.getCell(3).value)}`;
  let r = byKey.get(key);
  if (!r) {
    r = { name, botanical: cell(row.getCell(7).value), category: cell(row.getCell(2).value), rifmId: cell(row.getCell(3).value), principalCas: cas(cell(row.getCell(4).value)), otherCas: cas(cell(row.getCell(5).value)), constituents: [] };
    byKey.set(key, r);
  }
  const c = cas(cell(row.getCell(8).value))[0];
  const raw = cell(row.getCell(10).value);
  const percent = Number(raw.replace(',', '.'));
  if (!c || !Number.isFinite(percent)) { skipped.push(`${name}: ${cell(row.getCell(9).value)} = "${raw}"`); return; }
  r.constituents.push({ cas: c, name: cell(row.getCell(9).value), percent, amendment: cell(row.getCell(1).value) });
});
const ncs = [...byKey.values()];
const badCas = ncs.flatMap((r) => r.constituents.map((c) => c.cas)).filter((c) => !isValidCasChecksum(c));

// ---- Schiff bases ----
const sb = wb.getWorksheet('Schiff bases')!;
const schiff: { aldehyde: string; aldehydeCas: string[]; schiffBase: string; schiffBaseCas: string[]; percent: number }[] = [];
let sbHeader = 0;
sb.eachRow((row, n) => { if (!sbHeader && cell(row.getCell(1).value) === 'Aldehyde') sbHeader = n; });
sb.eachRow((row, n) => {
  if (n <= sbHeader) return;
  const percent = Number(cell(row.getCell(5).value).replace(',', '.'));
  if (!cell(row.getCell(3).value) || !Number.isFinite(percent)) return;
  schiff.push({ aldehyde: cell(row.getCell(1).value), aldehydeCas: cas(cell(row.getCell(2).value)), schiffBase: cell(row.getCell(3).value), schiffBaseCas: cas(cell(row.getCell(4).value)), percent });
});

const body = JSON.stringify({ ncs, schiff });
writeFileSync(new URL('../out/ifra-ncs.json', import.meta.url), JSON.stringify({
  id: 'ifra-ncs', version: '51st Amendment', source: 'IFRA, Annex on contributions from other sources to the IFRA Standards, 51st Amendment (ifra-51st-amendment-annex-on-contributions-from-other-sources.xlsx)',
  sourceSha256: createHash('sha256').update(readFileSync(src)).digest('hex'), built: new Date().toISOString().slice(0, 10), packSha256: createHash('sha256').update(body).digest('hex'),
  note: 'Indicative typical levels of IFRA-restricted constituents only; not a full composition. Company or supplier analytical data take precedence (IFRA Guidance 1.4 and 7.11).',
  skippedRows: skipped, ncs, schiff,
}));
console.log(`ifra-ncs: ${ncs.length} natural substances, ${ncs.reduce((a, r) => a + r.constituents.length, 0)} constituent rows, ${schiff.length} Schiff bases; skipped ${skipped.length} rows${skipped.length ? `: ${skipped.slice(0, 3).join(' | ')}` : ''}; CAS failing checksum: ${badCas.length}`);
