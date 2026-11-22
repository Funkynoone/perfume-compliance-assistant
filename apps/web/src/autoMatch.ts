import { autoIdentify, buildDictionary, confirmIdentity, parseFormula, setManualCas, syncLibrary, type Dictionary, type MaterialRecord } from '@pc/engine';
import type { Packs, Project } from './analysis';

export const makeDictionary = (packs: Packs): Dictionary => buildDictionary(packs.substances.records);

/**
 * Make the library match the formula text. Entries no line uses move to the archive (nothing is lost); a line that matches an archived entry
 * brings it back with its confirmations and documents. With create, lines without an entry get an automatic one.
 */
export function syncProject(p: Project, dict: Dictionary | null, create: boolean): Project {
  const r = syncLibrary({ lines: parseFormula(p.formulaText).lines, materials: p.materials, archive: p.archive ?? [], dict, create });
  return { ...p, materials: r.materials, archive: r.archive };
}

/** The library for the current formula: restored from the archive where possible, automatic entries for the rest. */
export function autoCreateEntries(p: Project, dict: Dictionary): MaterialRecord[] {
  return syncProject(p, dict, true).materials;
}

/** Retry the dictionary for materials that were not resolved (no match, or waiting for a pick) and have no CAS typed by hand. */
export function rematchUnresolved(p: Project, dict: Dictionary): MaterialRecord[] {
  return p.materials.map((m) => {
    const s = m.identity?.status;
    if (s !== 'no-match' && s !== 'needs-pick') return m;
    const again = autoIdentify(m.name, dict);
    return { ...again, id: m.id, aliases: m.aliases, supplier: m.supplier, supplierEmail: m.supplierEmail, documents: m.documents.length ? m.documents : again.documents };
  });
}

export function confirmAll(p: Project): MaterialRecord[] {
  return p.materials.map(confirmIdentity);
}

/** A pasted column of CAS numbers, one per formula line in order. Blank rows are skipped, invalid numbers are reported and not applied. */
export function applyCasColumn(p: Project, text: string): { materials: MaterialRecord[]; applied: number; errors: string[] } {
  const { lines } = parseFormula(p.formulaText);
  const rows = text.split(/\r?\n/).map((r) => r.trim());
  const materials = [...p.materials];
  const errors: string[] = [];
  let applied = 0;
  rows.forEach((raw, i) => {
    if (!raw || i >= lines.length) {
      if (raw && i >= lines.length) errors.push(`Row ${i + 1}: more CAS rows than formula lines (${lines.length})`);
      return;
    }
    const idx = materials.findIndex((m) => [m.name, ...m.aliases].includes(lines[i].name));
    if (idx < 0) { errors.push(`Row ${i + 1}: "${lines[i].name}" has no library entry yet`); return; }
    const { material, error } = setManualCas(materials[idx], raw);
    if (error) errors.push(`Row ${i + 1} (${lines[i].name}): ${error}`);
    else { materials[idx] = material; applied++; }
  });
  return { materials, applied, errors };
}
