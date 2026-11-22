import ExcelJS from 'exceljs';

/**
 * TEST ONLY. Makes a made-up "52nd Amendment" Standards Overview from the real 51st file, to prove that the importer, the diff view
 * and the dry run work before the real 52nd Amendment exists (expected early 2027). Every number in it is invented.
 * The edits are listed so a test can check that each one shows up in the diff.
 */
export interface FakeEdit { id: string; what: 'limit' | 'removed' | 'added' | 'type'; note: string }

const findRow = (ws: ExcelJS.Worksheet, col: number, startsWith: string): ExcelJS.Row => {
  let found: ExcelJS.Row | undefined;
  ws.eachRow((row, n) => { if (n >= 4 && !found && String(row.getCell(col).value ?? '').toLowerCase().startsWith(startsWith.toLowerCase())) found = row; });
  if (!found) throw new Error(`no row starting with "${startsWith}"`);
  return found;
};

export async function makeFakeAmendment(src: string, out: string): Promise<FakeEdit[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(src);
  const ws = wb.worksheets[0];
  const header = (ws.getRow(3).values as unknown[]).slice(1, 40).map((x) => String(x ?? '').trim());
  const col = (n: string) => header.indexOf(n) + 1;
  const [cKey, cName, cCas, cType, cCat4] = ['Key', 'Name of the IFRA Standard', 'CAS numbers', 'IFRA Standard type', 'Category 4 (%)'].map(col);
  const edits: FakeEdit[] = [];

  // 1. a limit drops so that a material in the golden formula would fail
  const coumarin = findRow(ws, cName, 'Coumarin');
  coumarin.getCell(cCat4).value = '0.05';
  edits.push({ id: String(coumarin.getCell(cKey).value), what: 'limit', note: 'Coumarin Category 4 limit lowered to 0.05 % (made up)' });
  // 2. a limit changes but the formula still passes
  const ionone = findRow(ws, cName, 'Methyl ionone, mixed');
  ionone.getCell(cCat4).value = '20';
  edits.push({ id: String(ionone.getCell(cKey).value), what: 'limit', note: 'Methyl ionone Category 4 limit lowered to 20 % (made up)' });
  // 3. a type changes
  const hs = findRow(ws, cName, 'Hexyl salicylate');
  hs.getCell(cType).value = 'RESTRICTION_SPECIFICATION';
  edits.push({ id: String(hs.getCell(cKey).value), what: 'type', note: 'Hexyl salicylate gets a specification (made up)' });
  // 4. a standard disappears
  const otne = findRow(ws, cName, '1-(1,2,3,4,5,6,7,8');
  const otneId = String(otne.getCell(cKey).value);
  ws.spliceRows(otne.number, 1);
  edits.push({ id: otneId, what: 'removed', note: 'OTNE standard removed (made up)' });
  // 5. a new standard applies to a material in the golden formula
  const last = ws.lastRow!;
  const row = ws.addRow([]);
  row.getCell(cKey).value = 'IFRA_STD_999';
  row.getCell(cName).value = 'Linalool (MADE-UP 52nd Amendment test entry)';
  row.getCell(cCas).value = '78-70-6';
  row.getCell(cType).value = 'RESTRICTION';
  row.getCell(cCat4).value = '0.3';
  void last;
  edits.push({ id: 'IFRA_STD_999', what: 'added', note: 'new Linalool standard with a Category 4 limit of 0.3 % (made up)' });

  await wb.xlsx.writeFile(out);
  return edits;
}
