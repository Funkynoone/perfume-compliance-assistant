import { HTMLElement, TextNode, parse, type Node } from 'node-html-parser';
import type { EuAnnexEntry, EuAnnexId } from '@pc/engine';
import { isValidCasChecksum } from './cas.ts';

export const ANNEXES: EuAnnexId[] = ['II', 'III', 'IV', 'V', 'VI'];

/** Column letters of the Official Journal tables, by annex. */
const COLS: Record<EuAnnexId, Record<string, number>> = {
  II: { ref: 0, name: 1, cas: 2, ec: 3 },
  III: { ref: 0, name: 1, inci: 2, cas: 3, ec: 4, productType: 5, maxConc: 6, other: 7, wording: 8 },
  IV: { ref: 0, name: 1, inci: 2, cas: 3, ec: 4, colour: 5, productType: 6, maxConc: 7, other: 8, wording: 9 },
  V: { ref: 0, name: 1, inci: 2, cas: 3, ec: 4, productType: 5, maxConc: 6, other: 7, wording: 8 },
  VI: { ref: 0, name: 1, inci: 2, cas: 3, ec: 4, productType: 5, maxConc: 6, other: 7, wording: 8 },
};

const MARKERS = /[▼►]\s*[A-Z]\d*\s*|◄/g; // amendment markers such as the M54 and C14 tags in the consolidated text
const FOOTNOTE = /\(\s*\*?\d+\s*\)/g; // footnote calls such as ( 40 )
// The Dutch text prints entry 151a as "151 bis" and entry 373 behind an opening quotation mark; both are read as the English reference.
const REF = /^(?:[▼►]\s*[A-Z]\d+\s+)?[“„"]?\s*(\d+(?:[a-z]{0,2}|\s*bis))\s*\.?\s*◄?$/;
const normRef = (r: string): string => r.replace(/\s*bis$/, 'a');

/** Split the xhtml into the five annexes by their anchor ids. */
export function sliceAnnexes(html: string): Record<EuAnnexId, string> {
  const ids = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  // English: anchor ids. Other languages: some annexes lack the anchor, so fall back to the heading (BIJLAGE, or BĲLAGE with the ligature).
  const heading = (i: string) => {
    const m = new RegExp(`title-annex-1"[^>]*>\\s*(?:ANNEX|B(?:IJ|\\u0132)LAGE)\\s+${i}\\s*<`).exec(html);
    return m ? m.index : -1;
  };
  const pos = ids.map((i) => { const a = html.indexOf(`id="anx_${i}"`); return { i, p: a >= 0 ? a : heading(i) }; }).filter((x) => x.p >= 0).sort((a, b) => a.p - b.p);
  const out = {} as Record<EuAnnexId, string>;
  for (const a of ANNEXES) {
    const k = pos.findIndex((x) => x.i === a);
    if (k < 0) throw new Error(`Annex ${a} anchor not found in the document`);
    out[a] = html.slice(pos[k].p, k + 1 < pos.length ? pos[k + 1].p : html.length);
  }
  return out;
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

function nearestTable(n: Node): HTMLElement | null {
  let p = n.parentNode as HTMLElement | null;
  while (p) {
    if (p.rawTagName?.toLowerCase() === 'table') return p;
    p = p.parentNode as HTMLElement | null;
  }
  return null;
}

/** Text lines of a cell. Nested tables (the (a), (b) lists) give one line per nested row. */
function cellLines(td: HTMLElement): string[] {
  const lines: string[] = [];
  let cur = '';
  const flush = () => { const t = norm(cur); if (t) lines.push(t); cur = ''; };
  const walk = (n: Node) => {
    if (n instanceof TextNode) { cur += n.text; return; }
    if (!(n instanceof HTMLElement)) return;
    const tag = n.rawTagName?.toLowerCase();
    if (tag === 'table') {
      flush();
      for (const tr of n.querySelectorAll('tr')) {
        if (nearestTable(tr) !== n) continue;
        const cells = tr.childNodes.filter((c): c is HTMLElement => c instanceof HTMLElement && /^t[dh]$/i.test(c.rawTagName ?? ''));
        const t = norm(cells.map((c) => cellLines(c).join(' ')).join(' '));
        if (t) lines.push(t);
      }
      return;
    }
    if (tag === 'br' || tag === 'p' || tag === 'div' || tag === 'li') { flush(); n.childNodes.forEach(walk); flush(); return; }
    n.childNodes.forEach(walk);
  };
  td.childNodes.forEach(walk);
  flush();
  return lines;
}

interface GridCell { id: number; lines: string[] }

/** Expand rowspan and colspan so every row has a cell per column. Cells keep an origin id. */
function toGrid(table: HTMLElement): GridCell[][] {
  const rows = table.querySelectorAll('tr').filter((tr) => nearestTable(tr) === table);
  const grid: GridCell[][] = [];
  const carry: Map<number, { cell: GridCell; left: number }> = new Map();
  let nextId = 1;
  for (const tr of rows) {
    const row: GridCell[] = [];
    let col = 0;
    // some rowspans in the source run past the end of their entry: a row that opens a new reference number drops all carried cells
    const firstTd = tr.childNodes.find((c): c is HTMLElement => c instanceof HTMLElement && /^t[dh]$/i.test(c.rawTagName ?? ''));
    if (carry.size && firstTd && REF.test(clean(cellLines(firstTd).join(' ')))) carry.clear();
    const place = () => {
      while (carry.has(col)) {
        const c = carry.get(col)!;
        row[col] = c.cell;
        if (--c.left === 0) carry.delete(col);
        col++;
      }
    };
    for (const td of tr.childNodes) {
      if (!(td instanceof HTMLElement) || !/^t[dh]$/i.test(td.rawTagName ?? '')) continue;
      place();
      const cell: GridCell = { id: nextId++, lines: cellLines(td) };
      const rs = Number(td.getAttribute('rowspan') ?? 1);
      const cs = Number(td.getAttribute('colspan') ?? 1);
      for (let k = 0; k < cs; k++) {
        row[col] = cell;
        if (rs > 1) carry.set(col, { cell, left: rs - 1 });
        col++;
      }
    }
    place();
    grid.push(row);
  }
  return grid;
}

const clean = (s: string) => norm(s.replace(MARKERS, ' '));
const cleanName = (s: string) => norm(clean(s).replace(FOOTNOTE, ' '));

export interface ParsedAnnex {
  annex: EuAnnexId;
  entries: EuAnnexEntry[];
  /** deletion rows (the "—————" lines) met in the table, with the entry they follow */
  deletionMarkers: number;
}

export function parseAnnex(annex: EuAnnexId, html: string, source: string): ParsedAnnex {
  const root = parse(html);
  const tables = root.querySelectorAll('table').filter((t) => !nearestTable(t));
  const main = tables.find((t) => /Reference number|Referentienummer|Ref\. nr\./i.test(norm(t.text).slice(0, 120)));
  if (!main) throw new Error(`Annex ${annex}: entry table not found`);
  const grid = toGrid(main);
  const c = COLS[annex];
  const entries: EuAnnexEntry[] = [];
  let deletionMarkers = 0;
  let started = false;
  let cur: { id: number; rows: GridCell[][]; ref: string } | null = null;
  const finish = () => {
    if (!cur) return;
    const col = (name: string): string[] => {
      const idx = c[name];
      if (idx === undefined) return [];
      const seen = new Set<number>();
      const out: string[] = [];
      for (const r of cur!.rows) {
        const cell = r[idx];
        if (!cell || seen.has(cell.id)) continue;
        seen.add(cell.id);
        out.push(...cell.lines.filter((l) => !/^[—\s]+$/.test(clean(l)) && !/^[—-]$/.test(l.trim())));
      }
      return out;
    };
    const casText = col('cas').join(' ');
    const allCas = casText.match(/\d{2,7}-\d{2}-\d/g) ?? [];
    const cas = [...new Set(allCas)];
    const ec = [...new Set((col('ec').join(' ').match(/\d{3}-\d{3}-\d/g) ?? []))];
    const names = col('name').map(cleanName).filter((x) => x && x !== '-');
    const inci = col('inci').map(cleanName).filter((x) => x && x !== '-');
    const other = col('other').map(clean).filter(Boolean);
    const wording = col('wording').map(clean).filter(Boolean);
    const productTypes = col('productType').map(clean).filter(Boolean);
    const maxConcentrations = col('maxConc').map(clean).filter(Boolean);
    const blank = !names.length && !inci.length && !cas.length && !other.length && !wording.length && !productTypes.length && !maxConcentrations.length;
    const refNumber = Number(cur.ref.match(/^\d+/)![0]);
    entries.push({
      annex, ref: cur.ref, refNumber, blank, names, inci, cas, ec,
      casInvalid: cas.filter((x) => !isValidCasChecksum(x)),
      colourIndex: annex === 'IV' ? col('inci').map(clean).join(' ') || undefined : undefined,
      colour: annex === 'IV' ? col('colour').map(clean).join(' ') || undefined : undefined,
      productTypes, maxConcentrations, other, wording,
      provenance: `${source}, Annex ${annex}, reference number ${cur.ref}`,
    });
    cur = null;
  };
  for (const row of grid) {
    const first = row[0];
    const t0 = first ? clean(first.lines.join(' ')) : '';
    if (!started) { if (/^a$/i.test(t0)) started = true; continue; } // skip the three header rows
    const flat = norm(row.map((x) => x?.lines.join(' ') ?? '').join(' '));
    // rows that only carry an amendment marker (and perhaps the deletion dashes) are not part of any entry
    const bare = clean(flat).replace(/[—\s-]/g, '');
    if (bare === '') { if (/—{3,}/.test(flat)) deletionMarkers++; continue; }
    if (/—{3,}/.test(flat) && !REF.test(t0)) { deletionMarkers++; continue; }
    const refMatch = first ? t0.match(REF) ?? first.lines.join(' ').match(REF) : null;
    if (refMatch && (!cur || first!.id !== cur.id)) {
      finish();
      cur = { id: first!.id, rows: [row], ref: normRef(refMatch[1]) };
    } else if (cur && first && first.id === cur.id) cur.rows.push(row);
    else if (cur && !t0 && row.some((x) => x?.lines.length)) cur.rows.push(row); // continuation row without a reference cell
    // anything else (amendment marker rows, footnotes) is ignored
  }
  finish();
  return { annex, entries, deletionMarkers };
}

/** Independent count: regex over the raw markup, no grid logic. Reads the first cell after every table row. */
export function rawReferenceScan(html: string): { count: number; highest: number; refs: string[] } {
  const refs: string[] = [];
  const re = /<tr\b[^>]*>\s*<td\b[^>]*>([\s\S]*?)<\/td>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const text = norm(m[1].replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, ' ')).replace(MARKERS, ' ').trim();
    const r = text.match(/^[“„"]?\s*(\d+(?:[a-z]{0,2}|\s*bis))\s*\.?$/);
    if (r) refs.push(normRef(r[1]));
  }
  const highest = Math.max(0, ...refs.map((x) => Number(x.match(/^\d+/)![0])));
  return { count: refs.length, highest, refs };
}

export interface AnnexCheck { annex: EuAnnexId; parsed: number; raw: number; highestParsed: number; highestRaw: number; gaps: number[]; ok: boolean; problems: string[] }

/** Compare the grid parse with the independent scan of the raw markup. */
export function checkCounts(parsed: ParsedAnnex, html: string): AnnexCheck {
  const raw = rawReferenceScan(html);
  const refs = parsed.entries.map((e) => e.ref);
  const problems: string[] = [];
  const dup = refs.filter((r, i) => refs.indexOf(r) !== i);
  if (dup.length) problems.push(`duplicate reference numbers: ${[...new Set(dup)].join(', ')}`);
  const parsedSet = new Set(refs);
  const onlyRaw = [...new Set(raw.refs)].filter((r) => !parsedSet.has(r));
  const onlyParsed = refs.filter((r) => !new Set(raw.refs).has(r));
  const rawCount = new Set(raw.refs).size;
  if (rawCount !== refs.length) problems.push(`parsed ${refs.length} entries but the independent scan finds ${rawCount} (difference ${refs.length - rawCount}); only in scan: ${onlyRaw.join(', ') || 'none'}; only in parse: ${onlyParsed.join(', ') || 'none'}`);
  // column alignment: text that belongs in one column must not turn up in another
  const isCas = (l: string) => /^\d{2,7}-\d{2}-\d$/.test(l.trim());
  const isEc = (l: string) => /^\d{3}-\d{3}-\d$/.test(l.trim());
  const misplaced = parsed.entries.filter((e) =>
    e.maxConcentrations.some((l) => /presence of the substance|shall be indicated/i.test(l)) ||
    [...e.productTypes, ...e.other, ...e.maxConcentrations].some((l) => isCas(l) || isEc(l)) ||
    e.inci.some(isCas));
  if (misplaced.length) problems.push(`column alignment looks wrong in ${misplaced.length} entries: ${misplaced.slice(0, 8).map((e) => e.ref).join(', ')}`);
  const highestParsed = Math.max(0, ...parsed.entries.map((e) => e.refNumber));
  if (highestParsed !== raw.highest) problems.push(`highest reference number: parse ${highestParsed}, scan ${raw.highest}`);
  const have = new Set(parsed.entries.map((e) => e.refNumber));
  const gaps = Array.from({ length: highestParsed }, (_, i) => i + 1).filter((n) => !have.has(n));
  return { annex: parsed.annex, parsed: refs.length, raw: rawCount, highestParsed, highestRaw: raw.highest, gaps, ok: problems.length === 0, problems };
}
