import ExcelJS from 'exceljs';
import type { IfraKind, IfraStandard } from '@pc/engine';

const KIND: Record<string, IfraKind> = { PROHIBITION: 'Prohibition', RESTRICTION: 'Restriction', SPECIFICATION: 'Specification' };
const MAX_COL = 40;

export function parseKinds(raw: string): IfraKind[] {
  return raw.split('_').map((k) => {
    const kind = KIND[k.trim().toUpperCase()];
    if (!kind) throw new Error(`unknown IFRA standard type: ${raw}`);
    return kind;
  });
}

/** Plain numbers only (decimal comma allowed). Anything annotated is returned as review text. */
export function parseCat4(v: unknown): { limit?: number; review?: string } {
  if (v === null || v === undefined || v === '') return {};
  if (typeof v === 'number') return { limit: v / 100 };
  const s = String(v).trim();
  if (/^\d+([.,]\d+)?$/.test(s)) return { limit: Number(s.replace(',', '.')) / 100 };
  return { review: `Category 4 cell is "${s}"` };
}

export async function parseIfraOverview(path: string): Promise<IfraStandard[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const ws = wb.worksheets[0];
  const header = (ws.getRow(3).values as unknown[]).slice(1, MAX_COL + 1).map((x) => String(x ?? '').trim());
  const col = (name: string) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`column missing: ${name}`);
    return i + 1;
  };
  const [cKey, cAmd, cName, cCas, cType, cCat4, cSyn] = ['Key', 'Amendment number', 'Name of the IFRA Standard', 'CAS numbers', 'IFRA Standard type', 'Category 4 (%)', 'Synonyms'].map(col);
  const out: IfraStandard[] = [];
  ws.eachRow((row, n) => {
    if (n < 4) return;
    const id = String(row.getCell(cKey).value ?? '').trim();
    if (!id.startsWith('IFRA_STD_')) return;
    const cas = [...new Set(String(row.getCell(cCas).value ?? '').match(/\d{2,7}-\d{2}-\d/g) ?? [])]; // the cell can carry comments such as (mixed isomers)
    const { limit, review } = parseCat4(row.getCell(cCat4).value);
    out.push({
      id,
      title: String(row.getCell(cName).value ?? '').trim(),
      kinds: parseKinds(String(row.getCell(cType).value ?? '')),
      cas,
      synonyms: String(row.getCell(cSyn).value ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
      cat4Limit: limit,
      group: cas.length > 1,
      review,
      provenance: `IFRA 51st Amendment Standards Overview, amendment ${row.getCell(cAmd).value}, row ${n}`,
    });
  });
  return out;
}
