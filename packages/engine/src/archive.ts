import { materialFromMatch, matchFormula, normaliseName, type MaterialRecord } from './library';
import { matchName, type Dictionary } from './match';
import type { FormulaLine } from './types';

/**
 * The material library follows the current formula. Entries the formula does not use move to an archive; nothing is deleted.
 * A line that matches an archived entry by normalised name or alias restores it with everything it had. A shared CAS number alone never merges
 * or restores anything: two entries with the same CAS stay separate entries and each shows a note (see sharingIdentity).
 */

/** One key per distinct identity: a single material by its CAS, a natural by its dictionary entry, anything else by its name. */
export function identityKey(m: MaterialRecord): string {
  if (m.type === 'single' && m.cas) return `cas:${m.cas}`;
  const st = m.identity?.status;
  const entry = (st === 'auto-matched' || st === 'confirmed') ? m.identity?.candidates?.[0]?.entryId : undefined;
  return entry && !m.cas ? `entry:${entry}` : `name:${m.id}`;
}

/** True when a person has done something to the entry that the dictionary could not redo: supplier data, documents, confirmation, composition. */
export function hasWork(m: MaterialRecord): boolean {
  return Boolean(
    m.supplier || m.supplierEmail || m.inci || m.purity !== undefined || m.defaultDilution !== undefined || m.solvent ||
    m.identity?.status === 'confirmed' || m.identity?.status === 'manual' ||
    m.documents.some((d) => d.status !== 'missing') || m.verification || m.constituents.length || m.compositionAccepted || m.readyException || m.typicalLevelsFrom,
  );
}

/** A line that names a supplier in brackets, for an entry whose supplier is set and different: not the same entry. */
const supplierConflict = (m: MaterialRecord, lineName: string): boolean => {
  const bracket = /\(([^)]+)\)/.exec(lineName)?.[1];
  if (!m.supplier || !bracket) return false;
  const a = normaliseName(m.supplier), b = normaliseName(bracket);
  return !(a.includes(b) || b.includes(a));
};
const names = (m: MaterialRecord) => [m.name, ...m.aliases].map(normaliseName);

export interface SyncInput {
  lines: FormulaLine[];
  materials: MaterialRecord[];
  archive: MaterialRecord[];
  /** needed to create entries and to find an archived entry by CAS */
  dict?: Dictionary | null;
  /** create entries for lines that have none. Off while the text is being typed, on for a paste and on leaving the field. */
  create: boolean;
}
export interface SyncResult {
  materials: MaterialRecord[];
  archive: MaterialRecord[];
  /** line names whose entry came back from the archive */
  restored: string[];
  /** line names that got a new automatic entry */
  created: string[];
  /** entries that moved to the archive */
  archived: string[];
}

/** Make the library match the formula. Pure: returns new arrays. */
export function syncLibrary(i: SyncInput): SyncResult {
  const active = [...i.materials];
  let arch = [...i.archive];
  const restored: string[] = [];
  const created: string[] = [];

  const seen = new Set<string>();
  for (const line of i.lines) {
    const key = normaliseName(line.name);
    if (seen.has(key)) continue;
    seen.add(key);
    if (active.some((m) => names(m).includes(key) && !supplierConflict(m, line.name))) continue;
    const ai = arch.findIndex((m) => names(m).includes(key) && !supplierConflict(m, line.name));
    if (ai >= 0) { active.push(arch[ai]); arch.splice(ai, 1); restored.push(line.name); continue; }
    if (!i.create || !i.dict) continue;
    // a new automatic entry, even when another entry has the same CAS: same substance is not the same entry
    const fresh = materialFromMatch(line.name, matchName(line.name, i.dict));
    active.push(fresh);
    created.push(line.name);
  }

  // entries that no line uses go to the archive, with everything they hold
  const used = new Set(matchFormula(i.lines, active).matched.map((x) => x.material.id));
  const keep = active.filter((m) => used.has(m.id));
  const out = active.filter((m) => !used.has(m.id));
  arch = [...arch.filter((a) => !out.some((o) => o.id === a.id)), ...out];

  return { materials: keep, archive: arch, restored, created, archived: out.map((m) => m.name) };
}

/**
 * Other entries that are the same substance (same CAS for a single, same dictionary entry for a natural) but a different entry, because their
 * name or supplier differs. They are never merged; both show a note.
 */
export function sharingIdentity(m: MaterialRecord, all: MaterialRecord[]): { key: string; label: string; others: MaterialRecord[] } | null {
  const key = identityKey(m);
  if (key.startsWith('name:')) return null;
  const others = all.filter((o) => o !== m && o.id !== m.id && identityKey(o) === key);
  if (!others.length) return null;
  return { key, label: key.startsWith('cas:') ? `CAS ${key.slice(4)}` : 'dictionary entry', others };
}

/** Formula lines that use a library entry (by its name or an alias). */
export function linesUsing(m: MaterialRecord, lines: FormulaLine[]): string[] {
  const n = new Set(names(m));
  return [...new Set(lines.filter((l) => n.has(normaliseName(l.name))).map((l) => l.name))];
}

/** Entries of the current library plus the archive: what a formula taken from an older version can be matched against. */
export function libraryWithArchive(materials: MaterialRecord[], archive: MaterialRecord[]): MaterialRecord[] {
  const ids = new Set(materials.map((m) => m.id));
  return [...materials, ...archive.filter((m) => !ids.has(m.id))];
}
