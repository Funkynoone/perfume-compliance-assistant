import type { Analysis } from './analysis';

export interface CheckRow {
  kind: 'IFRA' | 'EU Annex' | 'Allergen' | 'Margin of safety';
  key: string;
  label: string;
  level?: number;
  status: string;
  detail?: string;
}
export interface CheckChange {
  kind: CheckRow['kind'];
  key: string;
  label: string;
  before?: CheckRow;
  after?: CheckRow;
  change: 'new' | 'removed' | 'status' | 'level';
  /** a status that got worse, or a new problem. A level that merely moved is never called worse. */
  worse: boolean;
  direction?: 'up' | 'down';
}

/** One flat list of every check result, so two analyses can be compared row by row. */
export function checkRows(a: Analysis): CheckRow[] {
  return [
    ...a.ifra.map((r): CheckRow => ({ kind: 'IFRA', key: r.id, label: r.title, level: r.level, status: r.status, detail: r.limit !== undefined ? `limit ${(r.limit * 100).toPrecision(4)} %` : undefined })),
    ...a.annex.filter((f) => f.status !== 'label-only').map((f): CheckRow => ({ kind: 'EU Annex', key: f.key, label: f.names[0] ?? f.ref, level: f.level, status: f.status, detail: f.cap !== undefined ? `cap ${(f.cap * 100).toPrecision(4)} %` : undefined })),
    ...a.allergens.map((r): CheckRow => ({ kind: 'Allergen', key: String(r.entry), label: r.inci, level: r.level, status: r.declare ? 'declare' : 'below threshold' })),
    ...a.mos.map((r): CheckRow => ({ kind: 'Margin of safety', key: r.cas, label: r.materials.join(' + '), level: r.level, status: r.status, detail: r.mos !== undefined ? `MoS ${r.mos.toPrecision(4)}` : undefined })),
  ];
}

const BAD = new Set(['ttc-above', 'fail', 'present-prohibited', 'needs-decision', 'needs-review', 'not-expected-check', 'declare']);

/** What changed between two analyses: new, removed, a different status, or a level that moved by more than a rounding error. */
export function compareAnalyses(before: Analysis, after: Analysis): CheckChange[] {
  const b = new Map(checkRows(before).map((r) => [`${r.kind}|${r.key}`, r]));
  const a = new Map(checkRows(after).map((r) => [`${r.kind}|${r.key}`, r]));
  const out: CheckChange[] = [];
  for (const k of new Set([...b.keys(), ...a.keys()])) {
    const x = b.get(k), y = a.get(k);
    const r = (y ?? x)!;
    if (!x) out.push({ kind: r.kind, key: r.key, label: r.label, after: y, change: 'new', worse: BAD.has(y!.status) });
    else if (!y) out.push({ kind: r.kind, key: r.key, label: r.label, before: x, change: 'removed', worse: false });
    else if (x.status !== y.status) out.push({ kind: r.kind, key: r.key, label: r.label, before: x, after: y, change: 'status', worse: BAD.has(y.status) && !BAD.has(x.status) });
    else if (x.level !== undefined && y.level !== undefined && Math.abs(x.level - y.level) > 1e-9) out.push({ kind: r.kind, key: r.key, label: r.label, before: x, after: y, change: 'level', worse: false, direction: y.level > x.level ? 'up' : 'down' });
  }
  const order = { status: 0, new: 1, removed: 2, level: 3 };
  return out.sort((p, q) => Number(q.worse) - Number(p.worse) || order[p.change] - order[q.change]);
}
