import { formulaToText, parseFormula } from '@pc/engine';
import type { FormulaVersion, Project } from './analysis';

/** Normalised formula inputs: two working copies with the same key are the same formula. */
export function formulaKey(p: Pick<Project, 'formulaText' | 'concentrateShare' | 'mode'>): string {
  return `${p.mode}|${+p.concentrateShare.toFixed(8)}|${formulaToText(parseFormula(p.formulaText).lines)}`;
}

export const currentVersionRecord = (p: Pick<Project, 'versions' | 'currentVersion'>): FormulaVersion | undefined => p.versions.find((v) => v.number === p.currentVersion);

/** True when the working formula differs from the saved version it is based on (or nothing was ever saved). */
export function hasUnsavedEdits(p: Project): boolean {
  const v = currentVersionRecord(p);
  return !v || v.formulaKey !== formulaKey(p);
}

export function versionLabel(p: Project): string {
  const v = currentVersionRecord(p);
  if (!v) return 'Formula version: not saved yet';
  return `Formula version ${v.number} of ${p.versions.length} (saved ${v.date}, hash ${v.hash.slice(0, 12)})${hasUnsavedEdits(p) ? ', working copy has unsaved edits' : ''}`;
}
