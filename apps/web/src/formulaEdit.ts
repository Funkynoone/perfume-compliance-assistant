/**
 * Add one line to the formula text in the delimiter the text already uses (tab, semicolon or comma, as parseFormula decides).
 * A delimiter inside the name would break the row, so it is replaced by a space.
 */
export function appendFormulaLine(text: string, name: string, dilutionPercent: number, weightG: number): string {
  const rows = text.split(/\r?\n/).filter((r) => r.trim());
  const delim = rows.some((r) => r.includes('\t')) ? '\t' : rows.some((r) => r.includes(';')) ? ';' : rows.length ? ',' : '\t';
  const clean = name.split(delim).join(' ').replace(/\s+/g, ' ').trim();
  const dil = delim === ',' ? `${+dilutionPercent.toFixed(4)}%` : `${+dilutionPercent.toFixed(4)}%`;
  const line = [clean, dil, `${+weightG.toFixed(4)} g`].join(delim);
  return `${text.replace(/\s+$/, '')}${rows.length ? '\n' : ''}${line}`;
}
