import { normaliseForMatch } from './match';
import type { Constituent } from './types';

/**
 * IFRA Guidance for the use of the IFRA Standards (51st Amendment), sections 1.4 and 7.11: restricted substances present in natural complex
 * substances (NCS) must be counted. Absent the company's own analytical data, the typical levels of the "Annex on contributions from
 * other sources" are used; analytical data for the specific quality replace them.
 */
export interface NcsRecord {
  name: string;
  botanical: string;
  category: string;
  rifmId: string;
  principalCas: string[];
  otherCas: string[];
  constituents: { cas: string; name: string; percent: number; amendment: string }[];
}

/** A Schiff base counts as its restricted aldehyde at the listed level, by default assuming 100 % dissociation (Guidance 1.1, p.10). */
export interface SchiffBase {
  aldehyde: string;
  aldehydeCas: string[];
  schiffBase: string;
  schiffBaseCas: string[];
  percent: number;
}

export const NCS_SOURCE = 'IFRA, Annex on contributions from other sources to the IFRA Standards, 51st Amendment; IFRA Guidance sections 1.4 (p.12) and 7.11 to 7.12 (p.66)';

const STOP = new Set(['all', 'origins', 'origin', 'from', 'of', 'and', 'the', 'oil', 'extract', 'absolute', 'resinoid', 'essential']);
const tokens = (s: string) => normaliseForMatch(s.replace(/\([^)]*\)/g, ' '), 1).split(' ').filter((t) => t && !STOP.has(t));
const kind = (s: string) => (/resinoid/i.test(s) ? 'resinoid' : /absolute/i.test(s) ? 'absolute' : /extract/i.test(s) ? 'extract' : /oil/i.test(s) ? 'oil' : '');

export interface NcsCandidate { record: NcsRecord; score: number; how: 'same name' | 'same plant words' }

/**
 * Suggest NCS records for a material name. Never automatic: the assessor chooses. A suggestion needs every distinctive word of the
 * IFRA name to be present in the material name (or the other way round), and the same kind of product (oil, resinoid, absolute) when both say.
 */
export function ncsCandidates(name: string, records: NcsRecord[], limit = 6): NcsCandidate[] {
  const mt = tokens(name);
  if (!mt.length) return [];
  const mk = kind(name);
  const out: NcsCandidate[] = [];
  for (const r of records) {
    if (!r.constituents.length) continue;
    const rt = tokens(r.name);
    if (!rt.length) continue;
    const same = normaliseForMatch(r.name, 1) === normaliseForMatch(name, 1);
    const rk = kind(r.name);
    if (!same && mk && rk && mk !== rk) continue;
    const inM = rt.every((t) => mt.includes(t));
    const inR = mt.every((t) => rt.includes(t));
    if (same) out.push({ record: r, score: 3, how: 'same name' });
    else if (inM || inR) out.push({ record: r, score: inM && inR ? 2 : 1, how: 'same plant words' });
  }
  return out.sort((a, b) => b.score - a.score || a.record.name.length - b.record.name.length).slice(0, limit);
}

/** Typical levels as constituents. They cover only IFRA-restricted substances, so the composition stays incomplete. */
export function typicalConstituents(r: NcsRecord): Constituent[] {
  const byCas = new Map<string, Constituent>();
  for (const c of r.constituents) {
    const prev = byCas.get(c.cas);
    if (prev) prev.fraction = Math.max(prev.fraction, c.percent / 100); // the same CAS listed twice: keep the higher typical level
    else byCas.set(c.cas, { cas: c.cas, name: c.name, fraction: c.percent / 100, source: 'ifra-annex-typical' });
  }
  return [...byCas.values()];
}

export function schiffFor(cas: string | undefined, table: SchiffBase[] | undefined): { aldehydeCas: string; fraction: number; schiffBase: string }[] {
  if (!cas || !table) return [];
  return table.filter((s) => s.schiffBaseCas.includes(cas)).flatMap((s) => s.aldehydeCas.map((a) => ({ aldehydeCas: a, fraction: s.percent / 100, schiffBase: s.schiffBase })));
}
