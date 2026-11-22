import type { FormulaLine } from './types';

export function parseNumber(raw: string): { value: number; percent: boolean } | null {
  let s = raw.trim().replace(/g$/i, '').trim();
  const percent = s.endsWith('%');
  if (percent) s = s.slice(0, -1).trim();
  s = s.replace(/\s/g, '');
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
  if (!/^[+-]?\d*\.?\d+$/.test(s)) return null;
  return { value: Number(s), percent };
}

const HEADER_WORD = /^(material|materials|ingredient|ingredients|raw material|component|name|item|dilution|dil\.?|strength|weight|wt\.?|amount|quantity|qty|mass|grams?|g|%|parts?)(?![a-z])/i;

/** Column titles: no number in the dilution and weight cells, and at least two of the first three cells are title words. */
export function isHeaderRow(cells: string[]): boolean {
  const first = cells.slice(0, 3).filter(Boolean);
  if (first.length < 2) return false;
  if (parseNumber(cells[1] ?? '') && parseNumber(cells[2] ?? '')) return false;
  return first.filter((c) => HEADER_WORD.test(c)).length >= 2;
}

/** Parse pasted/CSV formula text: name, dilution, weight [, ignored columns]. */
export function parseFormula(text: string): { lines: FormulaLine[]; rejected: string[] } {
  const rows = text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  const delim = rows.some((r) => r.includes('\t')) ? '\t' : rows.some((r) => r.includes(';')) ? ';' : ',';
  const lines: FormulaLine[] = [];
  const rejected: string[] = [];
  for (const [index, row] of rows.entries()) {
    const cells = row.split(delim).map((c) => c.trim());
    const name = cells[0];
    // a first row of column titles (Material, Dilution, Weight ...) is not data and not a problem: skipped without a word
    if (index === 0 && isHeaderRow(cells)) continue;
    if (/^total$/i.test(name)) continue;
    const d = parseNumber(cells[1] ?? '');
    const w = parseNumber(cells[2] ?? '');
    if (!d || !w) {
      rejected.push(row); // header or line without weight
      continue;
    }
    const warnings: string[] = [];
    let dilution = d.percent ? d.value / 100 : d.value;
    if (!d.percent && dilution > 1) {
      warnings.push(`dilution ${d.value} read as percent`);
      dilution /= 100;
    }
    if (!(dilution > 0 && dilution <= 1) || !(w.value > 0)) {
      rejected.push(row);
      continue;
    }
    lines.push({ name, dilution, weight: w.value, warnings });
  }
  return { lines, rejected };
}
