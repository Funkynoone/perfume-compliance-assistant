import { ifraCheck, type IfraRow, type RollupResult } from './calc';
import type { IfraStandard } from './types';

export interface StandardChange {
  id: string;
  title: string;
  changes: string[];
}

export interface IfraPackDiff {
  added: IfraStandard[];
  removed: IfraStandard[];
  changed: StandardChange[];
  unchanged: number;
}

const pct = (x: number | undefined) => (x === undefined ? 'none' : `${+(x * 100).toPrecision(6)} %`);

/** Structural diff of two IFRA packs, keyed by standard id. */
export function diffIfraPacks(oldRecords: IfraStandard[], newRecords: IfraStandard[]): IfraPackDiff {
  const o = new Map(oldRecords.map((s) => [s.id, s]));
  const n = new Map(newRecords.map((s) => [s.id, s]));
  const added = newRecords.filter((s) => !o.has(s.id));
  const removed = oldRecords.filter((s) => !n.has(s.id));
  const changed: StandardChange[] = [];
  let unchanged = 0;
  for (const s of newRecords) {
    const prev = o.get(s.id);
    if (!prev) continue;
    const ch: string[] = [];
    if (prev.cat4Limit !== s.cat4Limit) ch.push(`Category 4 limit ${pct(prev.cat4Limit)} to ${pct(s.cat4Limit)}`);
    if (prev.kinds.join('+') !== s.kinds.join('+')) ch.push(`type ${prev.kinds.join(' + ')} to ${s.kinds.join(' + ')}`);
    const addCas = s.cas.filter((c) => !prev.cas.includes(c));
    const dropCas = prev.cas.filter((c) => !s.cas.includes(c));
    if (addCas.length) ch.push(`CAS added: ${addCas.join(', ')}`);
    if (dropCas.length) ch.push(`CAS removed: ${dropCas.join(', ')}`);
    if ((prev.review ?? '') !== (s.review ?? '')) ch.push(`review flag: ${prev.review ?? 'none'} to ${s.review ?? 'none'}`);
    if (prev.title !== s.title) ch.push(`title renamed to "${s.title}"`);
    if (ch.length) changed.push({ id: s.id, title: s.title, changes: ch });
    else unchanged++;
  }
  return { added, removed, changed, unchanged };
}

export type DryRunKind = 'newly-failing' | 'newly-passing' | 'limit-changed' | 'newly-applies' | 'no-longer-applies' | 'status-changed';
export interface DryRunRow {
  id: string;
  title: string;
  kind: DryRunKind;
  before?: IfraRow;
  after?: IfraRow;
}

const isFail = (r?: IfraRow) => r?.status === 'fail' || r?.status === 'present-prohibited';

/** Re-run the IFRA check for this formula against a candidate pack and list what would change. Only standards whose substance is present are compared. */
export function dryRunIfra(roll: RollupResult, current: IfraStandard[], candidate: IfraStandard[]): DryRunRow[] {
  const before = new Map(ifraCheck(roll, current).filter((r) => r.level > 0).map((r) => [r.id, r]));
  const after = new Map(ifraCheck(roll, candidate).filter((r) => r.level > 0).map((r) => [r.id, r]));
  const rows: DryRunRow[] = [];
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const b = before.get(id);
    const a = after.get(id);
    const title = (a ?? b)!.title;
    let kind: DryRunKind | null = null;
    if (!b && a) kind = 'newly-applies';
    else if (b && !a) kind = 'no-longer-applies';
    else if (b && a) {
      if (!isFail(b) && isFail(a)) kind = 'newly-failing';
      else if (isFail(b) && !isFail(a)) kind = 'newly-passing';
      else if (b.limit !== a.limit) kind = 'limit-changed';
      else if (b.status !== a.status) kind = 'status-changed';
    }
    if (kind) rows.push({ id, title, kind, before: b, after: a });
  }
  const order: DryRunKind[] = ['newly-failing', 'newly-applies', 'status-changed', 'limit-changed', 'no-longer-applies', 'newly-passing'];
  return rows.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind));
}
