import type { MaterialType } from './library';

/** One substance in the dictionary pack. CAS may be absent (naturals, bases). */
export interface SubstanceEntry {
  id: string;
  canonical: string;
  cas: string | null;
  relatedCas: string[];
  names: string[];
  /** EC numbers, when a supplier document or an official list gives them */
  ec?: string[];
  type: MaterialType;
  /** official-list (IFRA or EU list), verified-pubchem, pubchem-name-match, no-cas-by-design */
  status: string;
  sources: string[];
  /** which limits apply to which CAS, generated from the loaded packs */
  limitsNote?: string;
  note?: string;
}

export type MatchVia = 'cas-in-text' | 'exact' | 'normalised' | 'normalised-stereo' | 'fuzzy';
export interface MatchCandidate {
  entry: SubstanceEntry;
  via: MatchVia;
  confidence: number;
}
export interface MatchResult {
  input: string;
  /** auto: safe to apply provisionally; pick: user must choose; none: nothing found */
  decision: 'auto' | 'pick' | 'none';
  best?: MatchCandidate;
  candidates: MatchCandidate[];
  rejectedCas: string[];
  reason?: string;
  suggestedType: MaterialType;
}

const SUPPLIERS = ['iff', 'firmenich', 'givaudan', 'symrise', 'dsm', 'dsm-firmenich', 'takasago', 'basf', 'robertet', 'mane', 'drom', 'kao', 'bedoukian', 'sigma', 'merck', 'penta', 'bell', 'ungerer', 'treatt', 'lucas meyer', 'international flavors fragrances'];
const GRADE_WORDS = ['hc', 'extra', 'pure', 'puriss', 'synth', 'synthetic', 'natural', 'purified', 'tec', 'coeur', 'trade', 'grade', 'fcc', 'eu', 'usp'];

/** Level 1: case, accents, supplier names in brackets, dilution notes, punctuation. Level 2 also drops stereo descriptors. */
export function normaliseForMatch(raw: string, level: 1 | 2 = 1): string {
  let s = raw.replace(/α/g, 'alpha').replace(/β/g, 'beta').replace(/γ/g, 'gamma').replace(/δ/g, 'delta').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  s = s.replace(/\b\d+([.,]\d+)?\s*%\s*(in|dpg|tec|ipm|etoh|ethanol|solution|dilution)?[a-z ]{0,12}/g, ' '); // "10% in DPG"
  s = s.replace(/\(([^)]*)\)/g, (m, inner: string) => (SUPPLIERS.includes(inner.trim()) ? ' ' : ` ${inner} `));
  for (const sup of SUPPLIERS) s = s.replace(new RegExp(`\\b${sup}\\b`, 'g'), ' ');
  if (level === 2) {
    s = s.replace(/[([]\s*[+\-±]\s*[)\]]/g, ' ').replace(/\b(z|e|r|s|rs|dl|d|l|cis|trans|alpha|beta|gamma|delta)\b/g, ' ');
  }
  s = s.replace(/[^a-z0-9]+/g, ' ').trim();
  const words = s.split(' ').filter((w) => !GRADE_WORDS.includes(w));
  return words.join(' ');
}

export function isValidCas(cas: string): boolean {
  if (!/^\d{2,7}-\d{2}-\d$/.test(cas)) return false;
  const d = cas.replace(/-/g, '');
  let sum = 0;
  d.slice(0, -1).split('').reverse().forEach((x, i) => (sum += Number(x) * (i + 1)));
  return sum % 10 === Number(d.slice(-1));
}

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  const sim = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
  // different digits mean a different material (grade numbers, isomer locants): never let them look alike
  const da = a.match(/\d+/g)?.join(',') ?? '';
  const db = b.match(/\d+/g)?.join(',') ?? '';
  return da === db ? sim : sim * 0.6;
}

const NATURAL_WORDS = /\b(oil|resinoid|absolute|concrete|extract|essential|balsam|resin|tincture|infusion|distillate|cassis base|base)\b/i;
export function suggestType(name: string): MaterialType {
  if (/\bbase\b/i.test(name)) return 'base';
  return NATURAL_WORDS.test(name) ? 'natural' : 'single';
}

export interface Dictionary {
  entries: SubstanceEntry[];
  byCas: Map<string, SubstanceEntry>;
  names: { entry: SubstanceEntry; raw: string; n1: string; n2: string }[];
}

export function buildDictionary(entries: SubstanceEntry[]): Dictionary {
  const byCas = new Map<string, SubstanceEntry>();
  const rank = (e: SubstanceEntry) => ({ 'supplier-document': 5, 'owner-stated': 4, 'verified-pubchem': 3, 'public-web-source': 3, 'official-list': 2, 'pubchem-name-match': 1 } as Record<string, number>)[e.status] ?? 0;
  for (const e of entries) {
    for (const c of [e.cas, ...e.relatedCas]) if (c && (!byCas.has(c) || (e.cas === c && byCas.get(c)!.cas !== c) || rank(e) > rank(byCas.get(c)!))) byCas.set(c, e);
  }
  const names = entries.flatMap((entry) => [entry.canonical, ...entry.names].map((raw) => ({ entry, raw, n1: normaliseForMatch(raw, 1), n2: normaliseForMatch(raw, 2) })));
  return { entries, byCas, names };
}

const AUTO_MIN = 0.9;

export function matchName(input: string, dict: Dictionary): MatchResult {
  const found = new Map<string, MatchCandidate>();
  const keep = (c: MatchCandidate) => {
    const prev = found.get(c.entry.id);
    if (!prev || c.confidence > prev.confidence) found.set(c.entry.id, c);
  };
  const rejectedCas: string[] = [];
  const suggestedType = suggestType(input);

  // 1. exact CAS in the text, validated by checksum
  for (const tok of input.match(/\d{2,7}-\d{2}-\d/g) ?? []) {
    if (!isValidCas(tok)) { rejectedCas.push(tok); continue; }
    const e = dict.byCas.get(tok);
    if (e) keep({ entry: e, via: 'cas-in-text', confidence: 1 });
    else keep({ entry: { id: `cas:${tok}`, canonical: tok, cas: tok, relatedCas: [], names: [], type: suggestedType, status: 'user-typed', sources: ['CAS typed in the formula text, checksum valid, not in the dictionary'] }, via: 'cas-in-text', confidence: 0.95 });
  }

  // 2 to 4. names
  const nameText = input.replace(/\d{2,7}-\d{2}-\d/g, ' ').replace(/\s+/g, ' ').trim(); // CAS tokens are handled above
  const trimmed = nameText;
  const n1 = normaliseForMatch(nameText, 1);
  const n2 = normaliseForMatch(nameText, 2);
  // alternative reading: text before the first bracket and text inside it
  const parts = [n1, n2, ...(nameText.includes('(') ? [normaliseForMatch(nameText.replace(/\([^)]*\)/g, ' '), 1), normaliseForMatch(nameText.replace(/\([^)]*\)/g, ' '), 2)] : [])];
  for (const nm of dict.names) {
    if (nm.raw === trimmed) keep({ entry: nm.entry, via: 'exact', confidence: 1 });
    else if (n1 && nm.n1 === n1) keep({ entry: nm.entry, via: 'normalised', confidence: 0.97 });
    else if (parts.some((p) => p && (p === nm.n1 || p === nm.n2))) keep({ entry: nm.entry, via: n2 && nm.n2 === n2 ? 'normalised-stereo' : 'normalised', confidence: 0.92 });
    else if (n2 && nm.n2 === n2) keep({ entry: nm.entry, via: 'normalised-stereo', confidence: 0.92 });
  }

  // 5. fuzzy, only when nothing better was found, capped below the auto threshold
  if (![...found.values()].some((c) => c.confidence >= AUTO_MIN) && n2.length >= 4) {
    for (const nm of dict.names) {
      const sim = Math.max(similarity(n1, nm.n1), similarity(n2, nm.n2));
      if (sim >= 0.7) keep({ entry: nm.entry, via: 'fuzzy', confidence: Math.min(0.8, +(sim * 0.85).toFixed(2)) });
    }
  }

  // a supplier document or the owner's own statement settles which entry a trade name means
  const strong = (c: MatchCandidate) => (c.entry.status === 'supplier-document' || c.entry.status === 'owner-stated') && c.confidence >= AUTO_MIN;
  const candidates = [...found.values()].sort((a, b) => b.confidence - a.confidence || Number(strong(b)) - Number(strong(a))).slice(0, 5);
  const settled = candidates.find(strong);
  if (settled) {
    candidates.splice(candidates.indexOf(settled), 1);
    candidates.unshift(settled);
  }
  const best = candidates[0];
  if (!best) return { input, decision: 'none', candidates: [], rejectedCas, suggestedType, reason: rejectedCas.length ? `CAS ${rejectedCas.join(', ')} fails the checksum and no name matched` : 'No dictionary entry matches this name' };
  const second = candidates[1];
  const sameCas = (a: SubstanceEntry, b: SubstanceEntry) => a.cas === b.cas;
  const ambiguous = !strong(best) && !!second && second.confidence >= best.confidence - 0.05 && !sameCas(best.entry, second.entry);
  const weakSource = best.entry.status === 'pubchem-name-match' || (best.entry.status === 'user-typed' && best.via !== 'cas-in-text');
  if (best.confidence >= AUTO_MIN && !ambiguous && !weakSource) return { input, decision: 'auto', best, candidates, rejectedCas, suggestedType };
  return { input, decision: 'pick', best, candidates, rejectedCas, suggestedType, reason: ambiguous ? 'Several candidates are about equally likely' : weakSource ? 'Match rests on a weak source (trade name found only by a PubChem name search)' : 'Confidence is below the automatic threshold' };
}
