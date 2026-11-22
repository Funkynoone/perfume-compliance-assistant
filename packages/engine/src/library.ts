import { schiffFor, type SchiffBase } from './ncs';
import { isValidCas, matchName, type Dictionary, type MatchCandidate, type MatchResult } from './match';
import { parseNumber } from './parse';
import type { MaterialSpec } from './product';
import type { Constituent, FormulaLine, MaterialInfo, MaterialLibrary } from './types';

export type MaterialType = 'single' | 'natural' | 'mixture' | 'base';
export type DocKind = 'SDS' | 'IFRA_CERT' | 'ALLERGEN_DECL' | 'COA' | 'COMPOSITION' | 'FRAGRANCE_ASSESSMENT' | 'PACKAGING_DECL';
/** 'missing' is shown as "not requested". 'received' means the file is in hand, 'reviewed' means a person has read it. */
export type DocStatus = 'missing' | 'requested' | 'received' | 'reviewed' | 'not-applicable';

export const DOC_STATUS_LABEL: Record<DocStatus, string> = { missing: 'not requested', requested: 'requested', received: 'received', reviewed: 'reviewed', 'not-applicable': 'not applicable' };

export const DOC_LABEL: Record<DocKind, string> = {
  SDS: 'Safety data sheet',
  IFRA_CERT: 'IFRA certificate of conformity',
  ALLERGEN_DECL: 'Allergen declaration',
  COA: 'Certificate of analysis',
  COMPOSITION: 'Composition (constituents with CAS and %)',
  FRAGRANCE_ASSESSMENT: 'Supplier safety assessment of a fragrance compound',
  PACKAGING_DECL: 'Packaging declaration',
};

export interface MaterialDocument {
  kind: DocKind;
  status: DocStatus;
  /** requested/received dates as ISO strings; file reference is app-defined (e.g. attachment id) */
  requestedOn?: string;
  receivedOn?: string;
  reviewedOn?: string;
  /** attachment stored locally by the app: its key and the original file name */
  fileRef?: string;
  fileName?: string;
}

/** One line of section 3 of a safety data sheet. Percentages as printed: a range or a single value. */
export interface SdsCompositionRow { name?: string; cas: string; ec?: string; min?: number; max?: number }

/**
 * Identity read from a supplier document. A CAS number counts as verified only when this record exists, carries the date of the
 * document and names it, and the CAS in it is the one on the material.
 */
export interface IdentityVerification {
  documentKind: DocKind;
  /** which document, for example "Givaudan SDS rev. 4, section 3" */
  document: string;
  /** date of the document (ISO) */
  date: string;
  capturedOn: string;
  cas?: string;
  ec?: string[];
  composition: SdsCompositionRow[];
  /** a different CAS the library held before the document was captured */
  previousCas?: string;
}

export type IdentityStatus = 'auto-matched' | 'needs-pick' | 'confirmed' | 'manual' | 'no-match';
export interface IdentityCandidate { entryId: string; cas: string | null; canonical: string; confidence: number; status: string }
export interface MaterialIdentity {
  status: IdentityStatus;
  confidence?: number;
  via?: string;
  candidates?: IdentityCandidate[];
  source?: string;
  reason?: string;
}

export interface MaterialRecord {
  id: string;
  name: string;
  aliases: string[]; // other names used in formulas
  supplier?: string;
  supplierEmail?: string;
  cas?: string; // single materials only
  /** EC numbers from the supplier document or the dictionary; used to match EU annex entries when the CAS does not match */
  ec?: string[];
  inci?: string;
  type: MaterialType;
  /** Stored for the assessor. NOT applied in calculations: the roll-up treats a single material as 100 % of its CAS. */
  purity?: number;
  defaultDilution?: number;
  solvent?: string;
  constituents: Constituent[];
  documents: MaterialDocument[];
  notes?: string;
  /** how the identity was established; absent for records made before auto-matching existed (treated as manual) */
  identity?: MaterialIdentity;
  /** other CAS of the same trade product and the limits that apply to them, from the dictionary */
  relatedCas?: string[];
  limitsNote?: string;
  /** set when the constituents are IFRA typical levels chosen by the assessor (name of the IFRA record) */
  typicalLevelsFrom?: string;
  /** identity read from a supplier document; absent means the CAS is unverified */
  verification?: IdentityVerification;
  /** the assessor accepts an unverified identity for review, with a reason */
  /** the owner accepted the composition table as the basis for the checks; valid only while the table is unchanged */
  compositionAccepted?: { date: string; by?: string; key: string };
  /** intended function in the finished product (Decision 2013/674/EU 3.1) */
  func?: string;
  /** purity, impurities, reference method and certificate (3.2.1, 3.4.1) */
  spec?: MaterialSpec;
  readyException?: { reason: string; date: string; by?: string };
}

/** Documents needed per material type. Naturals and mixtures also need a composition. */
export function requiredDocs(type: MaterialType): DocKind[] {
  const base: DocKind[] = ['SDS', 'IFRA_CERT', 'ALLERGEN_DECL', 'COA'];
  if (type === 'single') return base;
  // a mixture or base bought as a fragrance compound also needs the supplier's own safety assessment (Decision 2013/674/EU, 4.3.1);
  // a natural is not a compound
  return type === 'natural' ? [...base, 'COMPOSITION'] : [...base, 'COMPOSITION', 'FRAGRANCE_ASSESSMENT'];
}

export function newMaterial(name: string, type: MaterialType = 'single', extra: Partial<MaterialRecord> = {}): MaterialRecord {
  return {
    id: normaliseName(name),
    name,
    aliases: [],
    type,
    constituents: [],
    documents: requiredDocs(type).map((kind) => ({ kind, status: 'missing' as const })),
    ...extra,
  };
}

export function normaliseName(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9+]+/g, ' ').trim();
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export function isIsoDate(s: string): boolean {
  if (!ISO_DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * True only when the identity comes from a supplier document with a date. A single material needs its CAS in that document;
 * a natural, mixture or base needs a captured composition. A CAS from the dictionary, a PubChem lookup or memory is never verified.
 */
export function identityVerified(m: MaterialRecord): boolean {
  const v = m.verification;
  if (!v || !isIsoDate(v.date) || !v.document.trim()) return false;
  if (m.type === 'single') return Boolean(m.cas && v.cas === m.cas && isValidCas(m.cas));
  return v.composition.length > 0 && v.composition.every((r) => isValidCas(r.cas));
}

const CAS_RE = /^\d{2,7}-\d{2}-\d$/;
export { isValidCas };

export interface ConstituentIssue {
  level: 'error' | 'warning';
  message: string;
}

/** Merge duplicate CAS rows (summing fractions) and report problems. */
export function checkConstituents(list: Constituent[]): { merged: Constituent[]; total: number; issues: ConstituentIssue[] } {
  const issues: ConstituentIssue[] = [];
  const byCas = new Map<string, Constituent>();
  for (const c of list) {
    if (!isValidCas(c.cas)) issues.push({ level: 'error', message: `Invalid CAS number (format or check digit): ${c.cas}` });
    if (!(c.fraction > 0 && c.fraction <= 1)) issues.push({ level: 'error', message: `Fraction out of range for ${c.cas}: ${c.fraction}` });
    const prev = byCas.get(c.cas);
    if (prev) {
      issues.push({ level: 'warning', message: `Duplicate CAS ${c.cas} merged` });
      if (prev.min !== undefined || c.min !== undefined) prev.min = (prev.min ?? prev.fraction) + (c.min ?? c.fraction);
      if (prev.max !== undefined || c.max !== undefined) prev.max = (prev.max ?? prev.fraction) + (c.max ?? c.fraction);
      prev.fraction += c.fraction;
      if (prev.source !== c.source) prev.source = 'estimated';
    } else byCas.set(c.cas, { ...c });
  }
  const merged = [...byCas.values()];
  const total = merged.reduce((a, c) => a + c.fraction, 0);
  if (total > 1 + 1e-6) issues.push({ level: 'error', message: `Constituents add up to ${(total * 100).toFixed(2)} %, more than 100 %` });
  else if (list.length && total < 1 - 1e-6) issues.push({ level: 'warning', message: `Constituents add up to ${(total * 100).toFixed(2)} %; the rest is unknown and the check stays incomplete` });
  return { merged, total, issues };
}

/** Parse a pasted composition table (name, CAS, percent). Rows without a valid CAS are rejected, never guessed. */
export function parseCompositionTable(text: string, source: Constituent['source'] = 'supplier'): { constituents: Constituent[]; rejected: string[] } {
  const rows = text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  const delim = rows.some((r) => r.includes('\t')) ? '\t' : rows.some((r) => r.includes(';')) ? ';' : ',';
  const constituents: Constituent[] = [];
  const rejected: string[] = [];
  for (const row of rows) {
    const cells = row.split(delim).map((c) => c.trim());
    const cas = cells.find((c) => CAS_RE.test(c));
    const pctCell = cells.slice().reverse().find((c) => c !== cas && parseNumber(c));
    const pct = pctCell ? parseNumber(pctCell) : null;
    if (!cas || !pct) {
      rejected.push(row);
      continue;
    }
    // certificates quote percent; a bare number is read as percent, not as fraction
    constituents.push({ cas, name: cells.find((c) => c !== cas && c !== pctCell && c), fraction: pct.value / 100, source });
  }
  return { constituents, rejected };
}

export interface FormulaMatchResult {
  matched: { line: FormulaLine; material: MaterialRecord }[];
  unmatched: FormulaLine[];
}

/** Match formula lines to library materials by normalised name or alias. */
export function matchFormula(lines: FormulaLine[], materials: MaterialRecord[]): FormulaMatchResult {
  const index = new Map<string, MaterialRecord>();
  for (const m of materials) for (const n of [m.name, ...m.aliases]) index.set(normaliseName(n), m);
  const matched: FormulaMatchResult['matched'] = [];
  const unmatched: FormulaLine[] = [];
  for (const line of lines) {
    const m = index.get(normaliseName(line.name));
    if (m) matched.push({ line, material: m });
    else unmatched.push(line);
  }
  return { matched, unmatched };
}

/** Convert records into the structure the roll-up uses. Keys are the formula line names. */
/** basis 'max' reads every constituent at the top of its range (worst case); 'typical' at its typical value. */
export function toRollupLibrary(lines: FormulaLine[], materials: MaterialRecord[], schiff?: SchiffBase[], basis: 'typical' | 'max' = 'typical'): MaterialLibrary {
  const lib: MaterialLibrary = {};
  for (const { line, material } of matchFormula(lines, materials).matched) {
    const { merged } = checkConstituents(material.constituents);
    const info: MaterialInfo = { name: material.name, casVerified: identityVerified(material) };
    if (merged.length) info.constituents = basis === 'max' ? merged.map((c) => ({ ...c, fraction: c.max ?? c.fraction })) : merged;
    else if (material.cas && material.type === 'single') {
      info.cas = material.cas;
      const extra = schiffFor(material.cas, schiff);
      if (extra.length) info.alsoContributes = extra.map((x) => ({ cas: x.aldehydeCas, fraction: x.fraction }));
    }
    lib[line.name] = info;
  }
  return lib;
}

export interface MaterialStatus {
  id: string;
  name: string;
  missingDocs: DocKind[];
  requestedDocs: DocKind[];
  hasCas: boolean;
  hasConstituents: boolean;
  /** identity read from a supplier document */
  verified: boolean;
  /** number of blocking gaps for a safety assessment */
  gaps: number;
}

export function materialStatus(m: MaterialRecord): MaterialStatus {
  const need = requiredDocs(m.type);
  const state = (k: DocKind) => m.documents.find((d) => d.kind === k)?.status ?? 'missing';
  const missingDocs = need.filter((k) => ['missing', 'requested'].includes(state(k)));
  const requestedDocs = need.filter((k) => state(k) === 'requested');
  const hasConstituents = checkConstituents(m.constituents).total > 0;
  const hasCas = m.type === 'single' ? Boolean(m.cas && isValidCas(m.cas)) : hasConstituents;
  const gaps = missingDocs.length + (hasCas ? 0 : 1) + (m.type !== 'single' && !hasConstituents ? 1 : 0);
  return { id: m.id, name: m.name, missingDocs, requestedDocs, hasCas, hasConstituents, verified: identityVerified(m), gaps };
}

export function libraryCompleteness(materials: MaterialRecord[]) {
  const st = materials.map(materialStatus);
  return {
    materials: st.length,
    withCas: st.filter((s) => s.hasCas).length,
    withAllDocs: st.filter((s) => s.missingDocs.length === 0).length,
    naturalsWithoutConstituents: materials.filter((m) => m.type !== 'single' && !materialStatus(m).hasConstituents).map((m) => m.name),
    totalGaps: st.reduce((a, s) => a + s.gaps, 0),
    perMaterial: st,
  };
}

/** Plain-text request for one supplier. Lists only documents that are missing and not yet requested, unless includeRequested. */
export function supplierRequest(supplier: string, materials: MaterialRecord[], opts: { sender: string; company?: string; includeRequested?: boolean }): string | null {
  const items = materials
    .map((m) => ({ m, s: materialStatus(m) }))
    .map(({ m, s }) => ({ m, docs: s.missingDocs.filter((d) => opts.includeRequested || !s.requestedDocs.includes(d)) }))
    .filter((x) => x.docs.length);
  if (!items.length) return null;
  const body = items
    .map(({ m, docs }) => `- ${m.name}${m.cas ? ` (CAS ${m.cas})` : ''}: ${docs.map((d) => DOC_LABEL[d]).join('; ')}`)
    .join('\n');
  return [
    `Subject: Documentation request for cosmetic safety assessment (${items.length} material${items.length > 1 ? 's' : ''})`,
    '',
    `Dear ${supplier},`,
    '',
    `We use your materials in a cosmetic product (fine fragrance, leave-on) placed on the EU market and need the documents below for the cosmetic product safety report under Regulation (EC) No 1223/2009. Please send, for the batch or grade we purchased:`,
    '',
    body,
    '',
    'For natural and complex materials, please give the constituents with CAS number and percentage, and state the IFRA Standards and allergens (Regulation (EU) 2023/1545) they affect. Please state the IFRA Amendment your certificate refers to.',
    '',
    'Kind regards,',
    opts.sender,
    opts.company ?? '',
  ].join('\n');
}

const toCandidate = (c: MatchCandidate): IdentityCandidate => ({ entryId: c.entry.id, cas: c.entry.cas, canonical: c.entry.canonical, confidence: c.confidence, status: c.entry.status });

/** Build a library record for a formula line from a dictionary match. Nothing here is confirmed. */
export function materialFromMatch(name: string, r: MatchResult): MaterialRecord {
  if (r.decision === 'auto' && r.best) {
    const e = r.best.entry;
    return newMaterial(name, e.type, {
      cas: e.cas ?? undefined,
      ec: e.ec?.length ? e.ec : undefined,
      inci: undefined,
      relatedCas: e.relatedCas.length ? e.relatedCas : undefined,
      limitsNote: e.limitsNote,
      notes: e.note,
      identity: { status: 'auto-matched', confidence: r.best.confidence, via: r.best.via, candidates: r.candidates.map(toCandidate), source: e.sources.join('; ') },
    });
  }
  if (r.decision === 'pick') {
    return newMaterial(name, r.suggestedType, { identity: { status: 'needs-pick', confidence: r.best?.confidence, via: r.best?.via, candidates: r.candidates.map(toCandidate), reason: r.reason } });
  }
  return newMaterial(name, r.suggestedType, { identity: { status: 'no-match', reason: r.reason, candidates: [] } });
}

export function autoIdentify(name: string, dict: Dictionary): MaterialRecord {
  return materialFromMatch(name, matchName(name, dict));
}

/** The user picks one candidate: that counts as a confirmation. */
export function applyCandidate(m: MaterialRecord, c: IdentityCandidate, dict: Dictionary): MaterialRecord {
  const e = dict.entries.find((x) => x.id === c.entryId);
  return {
    ...m,
    cas: c.cas ?? undefined,
    ec: e?.ec?.length ? e.ec : m.ec,
    type: e?.type ?? m.type,
    relatedCas: e?.relatedCas.length ? e.relatedCas : undefined,
    limitsNote: e?.limitsNote,
    identity: { status: 'confirmed', confidence: c.confidence, candidates: m.identity?.candidates, source: e?.sources.join('; ') },
  };
}

export function confirmIdentity(m: MaterialRecord): MaterialRecord {
  if (!m.identity || (m.identity.status !== 'auto-matched' && m.identity.status !== 'needs-pick')) return m;
  if (m.identity.status === 'needs-pick') return m; // nothing chosen yet
  return { ...m, identity: { ...m.identity, status: 'confirmed' } };
}

/** CAS typed by the user: checksum is enforced. */
export function setManualCas(m: MaterialRecord, cas: string): { material: MaterialRecord; error?: string } {
  const c = cas.trim();
  if (!c) return { material: { ...m, cas: undefined, identity: { status: 'no-match', reason: 'CAS removed' } } };
  if (!isValidCas(c)) return { material: m, error: `${c} is not a valid CAS number (format or check digit)` };
  return { material: { ...m, cas: c, identity: { status: 'manual', candidates: m.identity?.candidates } } };
}

/** True when results that depend on this material rest on an identity nobody has confirmed. */
export function isProvisional(m: MaterialRecord): boolean {
  const s = m.identity?.status;
  return (s === 'auto-matched' || s === 'needs-pick') && Boolean(m.cas);
}
