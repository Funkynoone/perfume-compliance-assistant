import { analyse, type FormulaVersion, type IssuedReport, type Packs, type Project, type ReviewEntry } from './analysis';
import { decisionPoints, fingerprint } from './review';
import { currentVersionRecord, formulaKey, hasUnsavedEdits, versionLabel } from './versionBasics';

export { currentVersionRecord, formulaKey, hasUnsavedEdits, versionLabel };

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const today = () => new Date().toISOString().slice(0, 10);

async function makeVersion(number: number, p: Pick<Project, 'formulaText' | 'concentrateShare' | 'mode'>, note: string, parent?: number): Promise<FormulaVersion> {
  const key = formulaKey(p);
  return { number, date: today(), note, hash: await sha256(key), formulaKey: key, formulaText: p.formulaText, concentrateShare: p.concentrateShare, mode: p.mode, parent, issued: [] };
}

/** Keep a tick only when the text it refers to is unchanged in the new formula; clear the others and say why. */
export function carryReview(old: Record<string, ReviewEntry>, newDps: { id: string; detail: string }[], fromVersion: number): Record<string, ReviewEntry> {
  const out: Record<string, ReviewEntry> = {};
  const byId = new Map(newDps.map((d) => [d.id, d]));
  for (const [id, e] of Object.entries(old)) {
    const d = byId.get(id);
    if (e.reviewed && d && e.fingerprint === fingerprint(d.detail)) { out[id] = e; continue; }
    if (e.reviewed) out[id] = { reviewed: false, note: `[tick cleared on a new version: the text changed since version ${fromVersion}] ${e.note}`.trim() };
    else out[id] = e;
  }
  return out;
}

/**
 * Save a new version. The old version keeps its review, assessor name and frozen snapshot; the new one starts
 * without a snapshot and with only the ticks whose text did not change.
 * `formula` replaces the working formula (a what-if edit or a restore); without it the current working copy is saved.
 */
export async function saveVersion(p: Project, packs: Packs, note: string, formula?: { formulaText: string; concentrateShare?: number; mode?: Project['mode'] }): Promise<Project> {
  let versions = p.versions;
  let cur = p.currentVersion;
  // the formula as it was before this edit becomes version 1 if nothing was saved yet
  if (!versions.length) {
    const first = await makeVersion(1, p, 'First saved state of this formula');
    versions = [first];
    cur = 1;
  }
  const archived = versions.map((v) => (v.number === cur ? { ...v, review: p.review, assessorName: p.assessorName, snapshot: p.snapshot } : v));
  const base = { formulaText: formula?.formulaText ?? p.formulaText, concentrateShare: formula?.concentrateShare ?? p.concentrateShare, mode: formula?.mode ?? p.mode };
  const next = await makeVersion(Math.max(...versions.map((v) => v.number)) + 1, base, note, cur);
  const moved: Project = { ...p, ...base, versions: [...archived, next], currentVersion: next.number, snapshot: undefined };
  const dps = decisionPoints(analyse(moved, packs), moved, packs);
  return { ...moved, review: carryReview(p.review, dps, cur) };
}

/** Make sure version 1 exists before anything is issued. */
export async function ensureVersion(p: Project): Promise<Project> {
  if (p.versions.length) return p;
  const first = await makeVersion(1, p, 'First saved state of this formula');
  return { ...p, versions: [first], currentVersion: 1 };
}

export function recordIssued(p: Project, doc: { id: string; title: string }, inputHash: string): Project {
  return {
    ...p,
    versions: p.versions.map((v) => (v.number === p.currentVersion ? { ...v, issued: [...v.issued, { doc: doc.id, title: doc.title, date: today(), inputHash, version: v.number }] } : v)),
  };
}

export interface ReportState extends IssuedReport { outdated: boolean; reason: string }

/** Every report issued so far, with whether it is still valid for the current formula and inputs. */
export function reportStates(p: Project, currentHash: string): ReportState[] {
  const out: ReportState[] = [];
  for (const v of p.versions) {
    for (const r of v.issued) {
      let outdated = false;
      let reason = 'current';
      if (v.number !== p.currentVersion) { outdated = true; reason = `issued for version ${v.number}; the formula is now version ${p.currentVersion}`; }
      else if (r.inputHash !== currentHash) { outdated = true; reason = 'the formula, library, exposure, tox entries or a data pack changed after it was issued'; }
      out.push({ ...r, outdated, reason });
    }
  }
  return out;
}
