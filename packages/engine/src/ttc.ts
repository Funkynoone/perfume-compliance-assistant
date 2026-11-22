import { isValidCas } from './match';
import { validateToxEntry, type PodType, type StudyDuration, type StudyRoute, type ToxEntry } from './tox';

/* ---------- Threshold of toxicological concern, as written in the SCCS Notes of Guidance ---------- */

export type CramerClass = 'I' | 'II' | 'III' | 'DNA-reactive';

const NOG = 'SCCS Notes of Guidance, 12th revision (SCCS/1647/22, corrigendum 2)';
export const TTC_SOURCE = `${NOG}, section 3-5.2.2, Table 10 on p.92: column "Cosmos/Munro/Federated DB (Yang et al., 2017)", the values marked * "currently recommended by the SCCS for cosmetics-related substances"`;

/** Thresholds in micrograms per kg body weight per day. Class II is "treated as Class III" (p.92). No value is ever chosen for the assessor. */
export const TTC_THRESHOLDS: Record<CramerClass, { ugPerKgBwDay: number; label: string }> = {
  I: { ugPerKgBwDay: 46, label: 'Cramer class I, no genotoxic alert: 46 ug/kg bw/day (2760 ug/person/day)' },
  II: { ugPerKgBwDay: 2.3, label: 'Cramer class II, no genotoxic alert: treated as class III, 2.3 ug/kg bw/day (138 ug/person/day)' },
  III: { ugPerKgBwDay: 2.3, label: 'Cramer class III, no genotoxic alert: 2.3 ug/kg bw/day (138 ug/person/day)' },
  'DNA-reactive': { ugPerKgBwDay: 0.0025, label: 'Potential DNA-reactive mutagen and/or carcinogen: 0.0025 ug/kg bw/day (0.15 ug/person/day)' },
};

/** The five criteria (p.92) and the exclusions (p.91) the assessor confirms before using TTC. */
export const TTC_CRITERIA = [
  'The substance is present at a very low level.',
  'The exposure is known.',
  'The chemical structure is known.',
  'The substance is not in a chemical class for which TTC is not applicable (SCCP/1171/08).',
  'The use is case by case and based on expert judgement.',
];
export const TTC_EXCLUSIONS = [
  'high potency carcinogens (aflatoxin-like, azoxy- or N-nitroso-compounds, benzidines, hydrazines)', 'inorganic chemicals', 'metals and organometallics', 'proteins', 'steroids',
  'chemicals known or predicted to bioaccumulate', 'nanomaterials', 'radioactive chemicals', 'mixtures of chemicals containing unknown chemical structures',
];
export const TTC_LIMITS = [
  `${NOG}, p.91: TTC "is currently not acceptable as a standalone alternative to a chemical-specific evaluation" for substances with specific data requirements under Regulation (EC) 1223/2009 (Annex substances); other lines of evidence and expert judgement are needed.`,
  `${NOG}, p.92 to 93: acceptable to justify the safety of impurities and of ingredients added to a final product at sufficiently low concentrations; not acceptable on its own for substances regulated under the Cosmetic Regulation (additional supporting data are needed).`,
  `${NOG}, p.93: TTC thresholds are external, oral, systemic values; the inhalation TTC "is not yet mature enough to be considered as a valid risk assessment tool" (relevant for a spray).`,
];

/** The assessor's TTC decision for one substance. There is no default class. */
export interface TtcEntry {
  cas: string;
  cramer: CramerClass;
  justification: string;
  /** the assessor confirms the five criteria and that the substance is not in an excluded class */
  criteriaConfirmed: boolean;
  enteredOn: string;
  assessorConfirmed: boolean;
}

export function validateTtc(e: Partial<TtcEntry>): string[] {
  const errors: string[] = [];
  if (!e.cramer || !(e.cramer in TTC_THRESHOLDS)) errors.push('Choose the Cramer class (or DNA-reactive): there is no default.');
  if (!e.justification?.trim()) errors.push('A justification for the class is required.');
  if (!e.criteriaConfirmed) errors.push('Confirm the five TTC criteria and that the substance is not in an excluded chemical class.');
  return errors;
}

/* ---------- bulk paste of points of departure from the assessor's own table ---------- */

/** The route of a study as typed in a table: oral, dermal or inhalation. Anything else is refused, never guessed. */
export function parseRoute(text: string): StudyRoute | undefined {
  const t = text.toLowerCase();
  if (/inhal/.test(t)) return 'inhalation';
  if (/dermal|cutaneous|skin|topical/.test(t)) return 'dermal';
  if (/oral|gavage|diet|drinking/.test(t)) return 'oral';
  return undefined;
}
export function parseDuration(text: string): StudyDuration | undefined {
  const t = text.toLowerCase().trim();
  if (!t) return undefined;
  if (/^90/.test(t)) return '90-day';
  if (/^28/.test(t)) return '28-day';
  if (/chronic/.test(t)) return 'chronic';
  if (/reprod|develop/.test(t)) return 'reproductive';
  if (t === 'other') return 'other';
  return undefined;
}

export interface ToxTableResult { entries: ToxEntry[]; errors: string[]; ignoredCas: string[] }

/**
 * Columns, in order: CAS, type (NOAEL/LOAEL/BMDL), value, unit, species, route (oral, dermal or inhalation), source document, page,
 * and optionally the study duration (90-day, 28-day, chronic, reproductive, other) and the dosing days per week.
 * Tab, semicolon or comma separated. Rows that fail are reported and never guessed; entries are saved unconfirmed.
 */
export function parseToxTable(text: string, knownCas: string[], today = new Date().toISOString().slice(0, 10)): ToxTableResult {
  const rows = text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
  const delim = rows.some((r) => r.includes('\t')) ? '\t' : rows.some((r) => r.includes(';')) ? ';' : ',';
  const out: ToxTableResult = { entries: [], errors: [], ignoredCas: [] };
  rows.forEach((row, i) => {
    const c = row.split(delim).map((x) => x.trim());
    if (i === 0 && !/^\d{2,7}-\d{2}-\d$/.test(c[0])) return; // header row
    const label = `Row ${i + 1} (${c[0] || 'no CAS'})`;
    if (!isValidCas(c[0])) { out.errors.push(`${label}: not a valid CAS number`); return; }
    const type = c[1]?.toUpperCase() as PodType;
    const value = Number((c[2] ?? '').replace(',', '.'));
    const route = parseRoute(c[5] ?? '');
    const duration = parseDuration(c[8] ?? '');
    const days = c[9] ? Number(c[9].replace(',', '.')) : undefined;
    const errs = validateToxEntry({ podType: ['NOAEL', 'LOAEL', 'BMDL'].includes(type) ? type : undefined, value, sourceDocument: c[6], studyRoute: route, dosingDaysPerWeek: days }, c[3] ?? '', { requireDuration: false });
    if (c[8] && !duration) errs.push('Study duration must be 90-day, 28-day, chronic, reproductive or other.');
    if (errs.length) { out.errors.push(`${label}: ${errs.join(' ')}`); return; }
    if (!knownCas.includes(c[0])) { out.ignoredCas.push(c[0]); return; }
    out.entries.push({ cas: c[0], podType: type, value, species: c[4] || undefined, route: c[5] || undefined, studyRoute: route, routeConfirmed: true, studyDuration: duration, dosingDaysPerWeek: days, sourceDocument: c[6], page: c[7] || undefined, enteredOn: today, assessorConfirmed: false });
  });
  return out;
}

export type ToxProgress = 'not-started' | 'read' | 'value-entered' | 'confirmed';

/** One status per substance: not started, read (she marked it), value entered (PoD or TTC), assessor confirmed. */
export function toxProgress(cas: string, tox: ToxEntry[], ttc: TtcEntry[], readOn: Record<string, string>): ToxProgress {
  const pod = tox.find((t) => t.cas === cas);
  const t = ttc.find((x) => x.cas === cas);
  if (pod?.assessorConfirmed || t?.assessorConfirmed) return 'confirmed';
  if (pod || t) return 'value-entered';
  if (readOn[cas]) return 'read';
  return 'not-started';
}
