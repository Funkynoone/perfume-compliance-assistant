import type { RollupResult } from './calc';
import { isValidCas, normaliseForMatch } from './match';
import type { EuAnnexEntry, EuAnnexId } from './types';

/* ---------- matching: CAS first, then EC, then exact normalised name. Never fuzzy. ---------- */

export interface AnnexIndex {
  entries: EuAnnexEntry[];
  byCas: Map<string, EuAnnexEntry[]>;
  byEc: Map<string, EuAnnexEntry[]>;
  byName: Map<string, EuAnnexEntry[]>;
}

const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const a = m.get(k); if (a) { if (!a.includes(v)) a.push(v); } else m.set(k, [v]); };

export function buildAnnexIndex(entries: EuAnnexEntry[]): AnnexIndex {
  const idx: AnnexIndex = { entries, byCas: new Map(), byEc: new Map(), byName: new Map() };
  for (const e of entries) {
    if (e.blank) continue;
    for (const c of e.cas) push(idx.byCas, c, e);
    for (const c of e.ec) push(idx.byEc, c, e);
    for (const n of [...e.names, ...e.inci]) {
      const k = normaliseForMatch(n.replace(/[;]+$/g, ''), 1);
      if (k.length >= 3) push(idx.byName, k, e);
    }
  }
  return idx;
}

export interface SubstanceIdentity { cas?: string; ec?: string[]; names?: string[] }
export type AnnexMatchVia = 'cas' | 'ec' | 'name';
export interface AnnexMatch { entry: EuAnnexEntry; via: AnnexMatchVia; confidence: number }

export const MATCH_CONFIDENCE: Record<AnnexMatchVia, number> = { cas: 1, ec: 0.9, name: 0.7 };

export function matchAnnex(id: SubstanceIdentity, idx: AnnexIndex): AnnexMatch[] {
  if (id.cas && isValidCas(id.cas)) {
    const hits = idx.byCas.get(id.cas);
    if (hits?.length) return hits.map((entry) => ({ entry, via: 'cas' as const, confidence: MATCH_CONFIDENCE.cas }));
  }
  const ecHits = [...new Set((id.ec ?? []).flatMap((e) => idx.byEc.get(e) ?? []))];
  if (ecHits.length) return ecHits.map((entry) => ({ entry, via: 'ec' as const, confidence: MATCH_CONFIDENCE.ec }));
  const nameHits = [...new Set((id.names ?? []).flatMap((n) => idx.byName.get(normaliseForMatch(n, 1)) ?? []))];
  return nameHits.map((entry) => ({ entry, via: 'name' as const, confidence: MATCH_CONFIDENCE.name }));
}

/* ---------- reading the restriction text of an entry ---------- */

export interface Cap { label: string | null; scope: string; value: number; raw: string; qualifier?: string; scopeClass: 'explicit' | 'general' | 'no' | 'unknown' }

const FINE = /fine fragrance|hydroalcoholic[- ]based fragrances?|hydroalcoholic fragrances?|eau de (?:toilette|parfum|cologne)|\bperfumes?\b/i;
const NO = /\boral\b|toothpaste|mouthwash|rinse[- ]off|\bhair\b|\bnail|\beyes?\b|\blips?\b|lipstick|deodorant|antiperspirant|sunscreen|shower|\bbath\b|shampoo|conditioner|\bface\b|\bhands?\b|body lotion|mucous|aerosol|children|toddler|infant|\bbab(?:y|ies)\b|make-?up|\bcream\b|\bpowder\b|\bdye|\bfoam\b|\bwipes?\b|\btattoo|\bsoap\b|\bgel\b/i;
const GENERAL = /^(?:all|any|other)\b.*\bproducts?\b|\bhydroalcoholic products?\b|\bleave[- ]on products?\b|^products?$|\bgeneral use\b|\ball cosmetic products\b|^other\b/i;
const LABEL_RUN = /^((?:\(\s*[a-z]{1,3}\s*\)\s*(?:and|or|,|&)?\s*)+)/i;
const RESTRICTIVE = /purity|peroxide|impurit|must not contain|nitros|only nanomaterials|nanomaterial|\bph\b|sum of the ratios|in combination|singly|not to be used|shall not be used|may not be used|maximum (?:level|amount)|keep out|avoid contact|warning|skin sensiti|prolonged|hydroxide|for professional|professional use/i;
const LABEL_CLAUSE = /presence of the substance|shall be indicated|must be indicated|list of ingredients|^[—-]\s*0[,.]00?1\s*%|^(?:\(\s*[a-z]{1,3}\s*\)\s*)+$/i;

const stripExcept = (s: string) => s.replace(/\(\s*except[^)]*\)/gi, ' ').replace(/\bwith the exception of\b.*$/i, ' ').replace(/\bexcept\b.*$/i, ' ').replace(/\s+/g, ' ').trim();

export function classifyScope(scope: string): Cap['scopeClass'] {
  const s = stripExcept(scope);
  if (!s) return 'unknown';
  if (FINE.test(s)) return 'explicit';
  if (NO.test(s)) return 'no';
  if (GENERAL.test(s)) return 'general';
  return 'unknown';
}

function labelsOf(text: string): { labels: string[]; rest: string } {
  const m = text.match(LABEL_RUN);
  if (!m) return { labels: [], rest: text.trim() };
  return { labels: [...m[1].matchAll(/\(\s*([a-z]{1,3})\s*\)/gi)].map((x) => x[1].toLowerCase()), rest: text.slice(m[0].length).trim() };
}

interface Item { labels: string[]; text: string }
function items(lines: string[]): Item[] {
  const out: Item[] = [];
  for (const l of lines) {
    const { labels, rest } = labelsOf(l);
    if (labels.length || !out.length) out.push({ labels, text: rest });
    else out[out.length - 1].text += ` ${rest}`;
  }
  return out;
}

const VALUE = /(\d+(?:[.,]\d+)?)\s*%/;
const toFraction = (s: string) => Number(s.replace(',', '.')) / 100;

/** Pair the maximum concentration lines with their product types. Returns null when the text cannot be read safely. */
export function readCaps(e: EuAnnexEntry): Cap[] | null {
  if (!e.maxConcentrations.length) return [];
  const pt = items(e.productTypes);
  const mc = items(e.maxConcentrations);
  const caps: Cap[] = [];
  const ptFor = (labels: string[]) => {
    if (!labels.length) return pt.length <= 1 ? pt[0]?.text ?? '' : null;
    const hit = pt.filter((p) => p.labels.some((l) => labels.includes(l)));
    return hit.length ? hit.map((p) => p.text).join('; ') : null;
  };
  // Lines such as "fine fragrance: 2,5 %" carry their own scope: join the continuation lines of a labelled item first.
  for (const m of mc) {
    const inline = [...m.text.matchAll(/([A-Za-z][A-Za-z \-/,]*?)\s*:\s*(\d+(?:[.,]\d+)?)\s*%/g)];
    if (inline.length) {
      for (const x of inline) {
        const scope = `${x[1].trim()}${m.labels.length ? ` (${m.labels.join(', ')})` : ''}`;
        const c = x[1].trim();
        caps.push({ label: m.labels[0] ?? null, scope: c, value: toFraction(x[2]), raw: `${x[1].trim()}: ${x[2]} %`, scopeClass: classifyScope(c) });
        void scope;
      }
      continue;
    }
    const v = m.text.match(VALUE);
    if (!v) return null; // a figure we cannot read as a percentage
    const rest = m.text.replace(VALUE, ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    if (/\b(?:mg|ppm|ng|µg|g\/)\b/i.test(m.text) || /\bas\b/i.test(rest)) return null; // other units or a basis such as "as Al"
    const scope = ptFor(m.labels);
    if (scope === null) return null;
    caps.push({ label: m.labels[0] ?? null, scope: scope || 'all products', value: toFraction(v[1]), raw: m.text, qualifier: rest || undefined, scopeClass: classifyScope(scope || 'all products') });
  }
  return caps;
}

/** Non-labelling conditions of an entry: other limitations and warnings, without the ingredient-list labelling clause. */
export function conditionLines(e: EuAnnexEntry): string[] {
  return [...e.other, ...e.wording].filter((l) => l.trim() && !LABEL_CLAUSE.test(l.trim()) && !/^[—-]\s*\d/.test(l.trim()));
}

/* ---------- the check ---------- */

export type AnnexStatus = 'fail' | 'pass' | 'needs-decision' | 'justified' | 'label-only' | 'not-expected-check';

export interface AnnexFinding {
  key: string; // annex + reference, stable id for justifications
  annex: EuAnnexId;
  ref: string;
  names: string[];
  matchedCas: { cas: string; level: number; via: AnnexMatchVia; confidence: number; materials: string[] }[];
  level: number;
  status: AnnexStatus;
  cap?: number;
  appliedScope?: string;
  reason: string;
  /** full wording for the assessor: product types, concentrations, conditions */
  wording: string[];
  conditions: string[];
  group: boolean;
  confidence: number;
  provenance: string;
  justification?: string;
}

export interface AnnexOptions {
  index: AnnexIndex;
  /** extra identity data per CAS (EC numbers from SDS, names) */
  identity?: (cas: string) => { ec?: string[]; names?: string[] };
  /** assessor justifications by finding key (Annex II trace or impurity cases) */
  justifications?: Record<string, string>;
}

const ENTRY_LABEL = (a: EuAnnexId, ref: string) => `Annex ${a} entry ${ref}`;

function describe(e: EuAnnexEntry): string[] {
  return [
    ...(e.productTypes.length ? [`Product type, body parts: ${e.productTypes.join(' | ')}`] : []),
    ...(e.maxConcentrations.length ? [`Maximum concentration: ${e.maxConcentrations.join(' | ')}`] : []),
    ...(e.other.length ? [`Other: ${e.other.join(' | ')}`] : []),
    ...(e.wording.length ? [`Wording of conditions of use and warnings: ${e.wording.join(' | ')}`] : []),
  ];
}

export function annexCheck(roll: RollupResult, opts: AnnexOptions): AnnexFinding[] {
  const groups = new Map<string, { entry: EuAnnexEntry; hits: AnnexFinding['matchedCas'] }>();
  for (const [cas, v] of roll.byCas) {
    if (v.level <= 0) continue;
    const extra = opts.identity?.(cas) ?? {};
    for (const m of matchAnnex({ cas, ec: extra.ec, names: extra.names }, opts.index)) {
      const key = `${m.entry.annex}-${m.entry.ref}`;
      const g = groups.get(key) ?? { entry: m.entry, hits: [] };
      g.hits.push({ cas, level: v.level, via: m.via, confidence: m.confidence, materials: [...new Set(v.contributors.map((c) => c.material))] });
      groups.set(key, g);
    }
  }
  const out: AnnexFinding[] = [];
  for (const [key, { entry: e, hits }] of groups) {
    const level = hits.reduce((a, h) => a + h.level, 0);
    const confidence = Math.min(...hits.map((h) => h.confidence));
    const label = ENTRY_LABEL(e.annex, e.ref);
    const base: Omit<AnnexFinding, 'status' | 'reason'> = {
      key, annex: e.annex, ref: e.ref, names: [...e.inci, ...e.names].slice(0, 3).map((n) => n.replace(/[;\s]+$/, '')), matchedCas: hits, level,
      wording: describe(e), conditions: conditionLines(e), group: hits.length > 1 || e.cas.length > 1, confidence, provenance: e.provenance,
    };
    const viaNote = hits.some((h) => h.via !== 'cas') ? ` Matched by ${[...new Set(hits.map((h) => h.via))].join(' and ')}, not by CAS: confidence ${Math.round(confidence * 100)} %.` : '';
    const groupNote = hits.length > 1 ? ` Group entry: the levels of ${hits.length} listed CAS numbers are summed.` : '';

    if (e.annex === 'II') {
      const just = opts.justifications?.[key];
      out.push({ ...base, status: just ? 'justified' : 'fail', justification: just,
        reason: just ? `${label} lists a prohibited substance. The assessor recorded a justification (for example a trace or an impurity): "${just}". The finding stays visible.${viaNote}`
          : `${label} lists a prohibited substance: any presence is a fail. If it is only a trace or an impurity, the assessor can record a justification.${viaNote}${groupNote}` });
      continue;
    }
    if (e.annex !== 'III') {
      out.push({ ...base, status: 'not-expected-check', reason: `${label} is a ${{ IV: 'colourant', V: 'preservative', VI: 'UV filter' }[e.annex]} entry. Not expected in a perfume: check why it is present. Its limits are not compared here.${viaNote}` });
      continue;
    }

    // Annex III
    const caps = readCaps(e);
    const conds = base.conditions;
    const childNote = /children (?:under|below) 3|below 3 years/i;
    const restrictive = conds.filter((c) => RESTRICTIVE.test(c) && !childNote.test(c));
    const wording = `Read the full wording below.`;
    if (caps === null) {
      out.push({ ...base, status: 'needs-decision', reason: `${label}: the maximum concentration cannot be read automatically (unusual unit, basis or layout). ${wording}${viaNote}${groupNote}` });
      continue;
    }
    if (caps.length === 0) {
      const scopes = items(e.productTypes);
      const onlyLabelling = conds.length === 0 && scopes.length === 0;
      if (onlyLabelling) { out.push({ ...base, status: 'label-only', reason: `${label} sets no concentration cap. It only requires the substance to be named in the ingredient list above 0.001 % (leave-on) or 0.01 % (rinse-off).${viaNote}` }); continue; }
      out.push({ ...base, status: 'needs-decision', reason: `${label} restricts use through conditions or product types without a concentration cap we can apply. ${wording}${viaNote}${groupNote}` });
      continue;
    }
    if (caps.some((c) => c.scopeClass === 'unknown')) {
      out.push({ ...base, status: 'needs-decision', reason: `${label}: the scope of at least one limit cannot be matched to a leave-on, non-oral fine fragrance (${caps.filter((c) => c.scopeClass === 'unknown').map((c) => `"${c.scope}"`).join(', ')}). ${wording}${viaNote}${groupNote}` });
      continue;
    }
    const explicit = caps.filter((c) => c.scopeClass === 'explicit');
    const general = caps.filter((c) => c.scopeClass === 'general');
    const used = explicit.length ? explicit : general;
    if (!used.length) {
      out.push({ ...base, status: 'needs-decision', reason: `${label}: every listed limit is for other product types (${caps.map((c) => c.scope).join('; ')}). Whether the substance is allowed in a fine fragrance is a decision for the assessor. ${wording}${viaNote}${groupNote}` });
      continue;
    }
    const cap = Math.min(...used.map((c) => c.value));
    const chosen = used.find((c) => c.value === cap)!;
    const assumed = childNote.test([...e.productTypes, ...conds].join(' ')) ? ' Assumes the product is not intended for children below 3 years of age.' : '';
    const fmt = (c: Cap) => `${c.scope} ${+(c.value * 100).toPrecision(5)} %`;
    const skippedNo = caps.filter((c) => !used.includes(c) && c.scopeClass === 'no');
    const skippedGeneral = explicit.length ? general : [];
    const skipNote = (skippedNo.length ? ` Not applied (other product types): ${skippedNo.map(fmt).join('; ')}.` : '')
      + (skippedGeneral.length ? ` More general limits are also listed (${skippedGeneral.map(fmt).join('; ')}); the specific fragrance limit takes precedence, the assessor confirms this reading.` : '');
    const specific = '';
    const fail = level > cap;
    const decision = !fail && restrictive.length > 0;
    out.push({
      ...base, cap, appliedScope: chosen.scope,
      status: fail ? 'fail' : decision ? 'needs-decision' : 'pass',
      reason: `${label}: cap ${+(cap * 100).toPrecision(5)} % for "${chosen.scope}" against ${+(level * 100).toPrecision(5)} % in the product.${specific}${skipNote}${assumed}${decision ? ` The entry also has conditions the software cannot apply (${restrictive.slice(0, 2).join(' | ')}): the assessor decides.` : ''}${viaNote}${groupNote}`,
    });
  }
  return out.sort((a, b) => rank(a) - rank(b) || b.level - a.level);
}

const ORDER: AnnexStatus[] = ['fail', 'needs-decision', 'not-expected-check', 'justified', 'pass', 'label-only'];
const rank = (f: AnnexFinding) => ORDER.indexOf(f.status);

export function annexSummary(findings: AnnexFinding[]) {
  const n = (s: AnnexStatus) => findings.filter((f) => f.status === s).length;
  return { fail: n('fail'), needsDecision: n('needs-decision'), notExpected: n('not-expected-check'), justified: n('justified'), pass: n('pass'), labelOnly: n('label-only') };
}

/** The stricter figure per CAS, for the "legal limit" columns next to IFRA and the allergen list. */
export interface LegalLimit { cas: string; cap?: number; text: string; entry: string; status: AnnexStatus }
export function legalLimits(findings: AnnexFinding[]): Map<string, LegalLimit> {
  const out = new Map<string, LegalLimit>();
  for (const f of findings) {
    for (const h of f.matchedCas) {
      const prev = out.get(h.cas);
      const entry = `Annex ${f.annex} ${f.ref}`;
      const next: LegalLimit = f.cap !== undefined
        ? { cas: h.cas, cap: f.cap, text: `${+(f.cap * 100).toPrecision(5)} % (${entry})`, entry, status: f.status }
        : f.status === 'label-only' ? { cas: h.cas, text: `label only (${entry})`, entry, status: f.status }
        : f.status === 'fail' && f.annex === 'II' ? { cas: h.cas, cap: 0, text: `prohibited (${entry})`, entry, status: f.status }
        : { cas: h.cas, text: `assessor decision (${entry})`, entry, status: f.status };
      const better = !prev || (next.cap !== undefined && (prev.cap === undefined || next.cap < prev.cap)) || (prev.cap === undefined && next.cap === undefined && prev.status === 'label-only');
      if (better) out.set(h.cas, next);
    }
  }
  return out;
}
