import {
  DOC_LABEL, identityVerified, isIsoDate, isValidCas, materialStatus, requiredDocs,
  type DocKind, type IdentityVerification, type MaterialRecord, type SdsCompositionRow,
} from './library';
import type { Constituent } from './types';

/** EC (EINECS/ELINCS) number check digit: sum of the first six digits weighted 1 to 6, modulo 11. */
export function isValidEc(ec: string): boolean {
  const m = /^(\d)(\d)(\d)-(\d)(\d)(\d)-(\d)$/.exec(ec.trim());
  if (!m) return false;
  const d = m.slice(1).map(Number);
  const sum = d.slice(0, 6).reduce((a, x, i) => a + x * (i + 1), 0);
  return sum % 11 === d[6];
}

// ---------------------------------------------------------------- SDS section 3 capture

const CAS_IN_TEXT = /\b\d{2,7}-\d{2}-\d\b/;
const EC_IN_TEXT = /\b\d{3}-\d{3}-\d\b/;

/** A percentage cell of section 3: "25 - 50", "≥ 25 - < 50", "<1", "5", "0,1 - 1". Returns bounds in percent. */
export function parsePercentRange(raw: string): { min?: number; max?: number } | null {
  const t = raw.replace(/%/g, '').replace(/[≥≤<>=]/g, ' ').replace(/,/g, '.').replace(/\s+/g, ' ').trim();
  const nums = t.match(/\d+(?:\.\d+)?/g)?.map(Number);
  if (!nums || !nums.length) return null;
  const less = /^[<≤]/.test(raw.replace(/\s/g, ''));
  if (nums.length === 1) return less ? { max: nums[0] } : { min: nums[0], max: nums[0] };
  return { min: Math.min(nums[0], nums[1]), max: Math.max(nums[0], nums[1]) };
}

/** Section 3 rows pasted as text (tab, semicolon or comma separated, any column order). A row needs a valid CAS; rows without are reported, never guessed. */
export function parseSdsComposition(text: string): { rows: SdsCompositionRow[]; rejected: string[] } {
  const lines = text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  const rows: SdsCompositionRow[] = [];
  const rejected: string[] = [];
  for (const line of lines) {
    const delim = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const cells = line.split(delim).map((c) => c.trim()).filter((c) => c !== '');
    const casCell = cells.find((c) => CAS_IN_TEXT.test(c));
    const cas = casCell?.match(CAS_IN_TEXT)?.[0];
    if (!cas || !isValidCas(cas)) { rejected.push(line); continue; }
    const ec = cells.map((c) => c.match(EC_IN_TEXT)?.[0]).find(Boolean);
    const name = cells.find((c) => c !== casCell && !EC_IN_TEXT.test(c) && !/^[\d\s.,%<>≥≤=–-]+$/.test(c));
    const pctCell = cells.find((c) => c !== casCell && !EC_IN_TEXT.test(c) && c !== name && /\d/.test(c));
    const range = pctCell ? parsePercentRange(pctCell) : null;
    rows.push({ cas, ...(name ? { name } : {}), ...(ec ? { ec } : {}), ...(range ?? {}) });
  }
  return { rows, rejected };
}

export interface SdsInput {
  documentKind?: DocKind;
  /** which document: supplier, title, revision, section */
  document: string;
  /** date of the document, ISO */
  date: string;
  cas?: string;
  ec?: string;
  composition: SdsCompositionRow[];
}

/**
 * Record identity read from a supplier document. Refuses anything without a document name and a valid date, an invalid CAS or EC,
 * or (for naturals, mixtures and bases) an empty composition. Never accepts a date in the future.
 */
export function captureSds(m: MaterialRecord, input: SdsInput, today: string): { material: MaterialRecord; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const document = input.document.trim();
  if (!document) errors.push('Name the document (supplier, title, revision).');
  if (!isIsoDate(input.date)) errors.push('Enter the date of the document as YYYY-MM-DD.');
  else if (input.date > today) errors.push('The document date is in the future.');
  const cas = input.cas?.trim() || undefined;
  const ec = input.ec?.trim() || undefined;
  if (m.type === 'single') {
    if (!cas) errors.push('A single material needs the CAS number from section 3.');
    else if (!isValidCas(cas)) errors.push(`${cas} is not a valid CAS number (format or check digit).`);
  } else if (!input.composition.length) errors.push('Enter at least one composition row from section 3.');
  if (cas && m.type !== 'single' && !isValidCas(cas)) errors.push(`${cas} is not a valid CAS number (format or check digit).`);
  if (ec && !isValidEc(ec)) errors.push(`${ec} is not a valid EC number (format or check digit).`);
  for (const r of input.composition) {
    if (!isValidCas(r.cas)) errors.push(`Composition row ${r.cas}: not a valid CAS number.`);
    if (r.ec && !isValidEc(r.ec)) errors.push(`Composition row ${r.cas}: EC ${r.ec} is not valid.`);
    if (r.min !== undefined && r.max !== undefined && r.min > r.max) errors.push(`Composition row ${r.cas}: minimum above maximum.`);
    if ((r.max ?? 0) > 100 || (r.min ?? 0) > 100) errors.push(`Composition row ${r.cas}: above 100 %.`);
  }
  if (errors.length) return { material: m, errors, warnings };
  if (m.type === 'single' && m.cas && cas !== m.cas) warnings.push(`The supplier document gives CAS ${cas}, the library had ${m.cas}. The document wins; the old number is kept as a note.`);
  const verification: IdentityVerification = {
    documentKind: input.documentKind ?? 'SDS', document, date: input.date, capturedOn: today,
    ...(cas ? { cas } : {}), ...(ec ? { ec: [ec] } : {}), composition: input.composition,
    ...(m.type === 'single' && m.cas && cas !== m.cas ? { previousCas: m.cas } : {}),
  };
  const sds = m.documents.find((d) => d.kind === (input.documentKind ?? 'SDS'));
  const documents = sds && ['received', 'reviewed'].includes(sds.status)
    ? m.documents
    : [...m.documents.filter((d) => d !== sds), { kind: input.documentKind ?? 'SDS', status: 'received' as const, receivedOn: input.date <= today ? today : input.date, ...(sds?.requestedOn ? { requestedOn: sds.requestedOn } : {}) }];
  return {
    material: {
      ...m,
      ...(m.type === 'single' && cas ? { cas } : {}),
      ec: ec ? [...new Set([...(m.ec ?? []), ec])] : m.ec,
      verification,
      documents,
      identity: { status: 'confirmed', source: `${document}, dated ${input.date}` },
    },
    errors, warnings,
  };
}

/** Upper bounds of section 3 ranges as constituent fractions, flagged "estimated": the safe reading for restricted substances. Rows with no upper bound are skipped and returned. */
export function compositionToConstituents(rows: SdsCompositionRow[]): { constituents: Constituent[]; skipped: string[] } {
  const constituents: Constituent[] = [];
  const skipped: string[] = [];
  for (const r of rows) {
    if (r.max === undefined) { skipped.push(r.cas); continue; }
    constituents.push({ cas: r.cas, name: r.name, fraction: r.max / 100, source: 'estimated' });
  }
  return { constituents, skipped };
}

// ---------------------------------------------------------------- request pack

const DOC_REQUEST_TEXT: Record<DocKind, string> = {
  SDS: 'Safety data sheet (current version, section 3 completed with CAS and EC numbers)',
  IFRA_CERT: 'IFRA certificate of conformity, 51st Amendment (Category 4, fine fragrance)',
  ALLERGEN_DECL: 'Allergen declaration: every individual substance listed in Annex III to Regulation (EC) No 1223/2009, including the additions of Regulation (EU) 2023/1545, present above 0.001 % w/w, with CAS number and concentration',
  COA: 'Certificate of analysis for the batch or lot supplied',
  COMPOSITION: 'Full composition: constituents with CAS number and percentage',
  FRAGRANCE_ASSESSMENT: 'The safety assessment by the supplier of this fragrance compound, or the information relevant for a safety assessment, including the regulated substances in it with their concentrations (Decision 2013/674/EU, section 3.1 and 4.3.1)',
  PACKAGING_DECL: 'Declaration on the packaging material in contact with the product: composition, technically unavoidable impurities, possible migration',
};

export interface RequestItem { material: string; id: string; type: MaterialRecord['type']; cas: string; casVerified: boolean; docs: DocKind[] }
export interface SupplierRequest {
  supplier: string;
  email?: string;
  subject: string;
  body: string;
  items: RequestItem[];
}

export const NO_SUPPLIER = '(supplier not set)';

/**
 * One English request per supplier for the materials given (pass the materials used in the formula).
 * Lists the documents not yet received: "not requested" always, "requested" only when includeRequested.
 */
export function buildSupplierRequests(materials: MaterialRecord[], opts: { sender: string; company?: string; includeRequested?: boolean }): SupplierRequest[] {
  const groups = new Map<string, RequestItem[]>();
  const emails = new Map<string, string>();
  for (const m of materials) {
    const state = (k: DocKind) => m.documents.find((d) => d.kind === k)?.status ?? 'missing';
    const docs = requiredDocs(m.type).filter((k) => state(k) === 'missing' || (opts.includeRequested && state(k) === 'requested'));
    if (!docs.length) continue;
    const supplier = m.supplier?.trim() || NO_SUPPLIER;
    if (m.supplierEmail && !emails.has(supplier)) emails.set(supplier, m.supplierEmail);
    const list = groups.get(supplier) ?? [];
    list.push({ material: m.name, id: m.id, type: m.type, cas: m.cas ?? '', casVerified: identityVerified(m), docs });
    groups.set(supplier, list);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([supplier, items]) => {
    const lines = items.map((it) => [
      `${it.material}${it.cas ? ` (CAS ${it.cas} as we hold it, please confirm)` : ' (CAS not yet known, please state it)'}`,
      ...it.docs.map((d) => `   - ${DOC_REQUEST_TEXT[d]}`),
    ].join('\n'));
    const body = [
      `Dear ${supplier === NO_SUPPLIER ? '[supplier]' : supplier},`,
      '',
      'We use your materials in a cosmetic product (fine fragrance, leave-on) that will be placed on the EU market, and we need the documents below for the cosmetic product safety report under Regulation (EC) No 1223/2009. Please send them for the grade and batch we purchased:',
      '',
      lines.join('\n\n'),
      '',
      'For each material please also confirm the CAS number and EC number, so that our records match your documents. For natural and complex materials, please state the IFRA Standards and allergens they affect. Please say which IFRA Amendment your certificate refers to.',
      '',
      'Thank you and kind regards,',
      opts.sender,
      opts.company ?? '',
    ].join('\n').trimEnd();
    return {
      supplier, email: emails.get(supplier),
      subject: `Documentation request for cosmetic safety assessment (${items.length} material${items.length > 1 ? 's' : ''})`,
      body, items,
    };
  });
}

export function requestToText(r: SupplierRequest): string {
  return `${r.email ? `To: ${r.email}\n` : ''}Subject: ${r.subject}\n\n${r.body}`;
}

const csvCell = (v: string): string => {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // spreadsheet formula guard
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** One row per material and supplier, RFC 4180 quoting. */
export function requestsToCsv(rs: SupplierRequest[]): string {
  const head = ['Supplier', 'Supplier email', 'Material', 'Type', 'CAS held', 'CAS status', 'Documents requested'];
  const rows = rs.flatMap((r) => r.items.map((it) => [r.supplier, r.email ?? '', it.material, it.type, it.cas, it.cas ? (it.casVerified ? 'verified from a supplier document' : 'UNVERIFIED') : 'none', it.docs.map((d) => DOC_LABEL[d]).join('; ')]));
  return [head, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Mark the listed documents as requested on the given date. Documents already further along are left alone. */
export function markRequested(materials: MaterialRecord[], requests: SupplierRequest[], date: string): MaterialRecord[] {
  const want = new Map<string, Set<DocKind>>();
  for (const r of requests) for (const it of r.items) want.set(it.id, new Set(it.docs));
  return materials.map((m) => {
    const docs = want.get(m.id);
    if (!docs) return m;
    return { ...m, documents: m.documents.map((d) => (docs.has(d.kind) && d.status === 'missing' ? { ...d, status: 'requested' as const, requestedOn: date } : d)) };
  });
}

// ---------------------------------------------------------------- readiness for assessor review

export interface ReadinessBlocker { id: string; name: string; reason: string }
export interface Readiness {
  ready: boolean;
  blockers: ReadinessBlocker[];
  /** materials let through by a documented exception */
  excepted: { id: string; name: string; reason: string; date: string }[];
}

/** An exception counts only with a written reason and a date. */
export const hasException = (m: MaterialRecord): boolean => Boolean(m.readyException?.reason.trim() && m.readyException.date && isIsoDate(m.readyException.date));

/** Every material in the formula needs a verified identity, or a documented exception from the assessor. */
export function readiness(materials: MaterialRecord[]): Readiness {
  const blockers: ReadinessBlocker[] = [];
  const excepted: Readiness['excepted'] = [];
  for (const m of materials) {
    if (identityVerified(m)) continue;
    if (hasException(m)) { excepted.push({ id: m.id, name: m.name, reason: m.readyException!.reason.trim(), date: m.readyException!.date }); continue; }
    const s = materialStatus(m);
    blockers.push({ id: m.id, name: m.name, reason: !s.hasCas ? 'no CAS number or composition' : m.type === 'single' ? 'CAS not verified from a supplier document' : 'composition not captured from a supplier document' });
  }
  return { ready: blockers.length === 0, blockers, excepted };
}

// ---------------------------------------------------------------- tracker

/** Change one document status and keep the dates honest: a date is set when the step is first reached and cleared when it is undone. */
export function setDocStatus(m: MaterialRecord, kind: DocKind, status: MaterialRecord['documents'][number]['status'], today: string): MaterialRecord {
  const prev = m.documents.find((d) => d.kind === kind) ?? { kind, status: 'missing' as const };
  const next = { ...prev, status };
  const order = { missing: 0, requested: 1, received: 2, reviewed: 3, 'not-applicable': 0 } as const;
  const rank = order[status];
  if (rank < 1) delete next.requestedOn; else next.requestedOn = prev.requestedOn ?? today;
  if (rank < 2) delete next.receivedOn; else next.receivedOn = prev.receivedOn ?? today;
  if (rank < 3) delete next.reviewedOn; else next.reviewedOn = prev.reviewedOn ?? today;
  if (status === 'missing' || status === 'requested') { delete next.fileRef; delete next.fileName; }
  return { ...m, documents: [...m.documents.filter((d) => d.kind !== kind), next] };
}
