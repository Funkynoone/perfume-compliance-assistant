/**
 * Records of the finished product for Part A of the cosmetic product safety report (Decision 2013/674/EU, sections 3.1 to 3.10).
 * The software captures evidence; it never judges it. Wording shown to people lives in the web resource file productStrings.ts.
 */

export const newRecordId = (): string => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------- 3.1 composition of the finished product

export type IngredientKind = 'ethanol' | 'water' | 'other';
/** An ingredient that is not part of the fragrance concentrate: denatured ethanol, water, antioxidant, colour, UV filter and so on. */
export interface ProductIngredient { id: string; name: string; kind: IngredientKind; func: string; percent?: number; supplier?: string; note?: string }

export interface CompositionCheck {
  /** weight percent of the concentrate as weighed */
  concentratePercent: number;
  /** sum of the other ingredients, when every one has a percentage */
  othersPercent?: number;
  total?: number;
  ok: boolean;
  problems: string[];
}
const TOLERANCE = 0.05; // percentage points

/** The concentrate share plus the other ingredients must add up to 100 % w/w. A warning, never a block. */
export function compositionCheck(ingredients: ProductIngredient[], concentrateShare: number): CompositionCheck {
  const concentratePercent = concentrateShare * 100;
  const problems: string[] = [];
  if (!ingredients.length) problems.push('No other ingredient is recorded: the denatured ethanol, water and any other ingredient of the finished product are missing.');
  for (const i of ingredients) {
    if (!i.name.trim()) problems.push('An ingredient has no name.');
    if (!i.func.trim()) problems.push(`${i.name || 'An ingredient'} has no function.`);
    if (i.percent === undefined || !(i.percent >= 0)) problems.push(`${i.name || 'An ingredient'} has no percentage w/w.`);
  }
  const complete = ingredients.length > 0 && ingredients.every((i) => i.percent !== undefined && i.percent >= 0);
  const othersPercent = complete ? ingredients.reduce((s, i) => s + i.percent!, 0) : undefined;
  const total = othersPercent === undefined ? undefined : othersPercent + concentratePercent;
  if (total !== undefined && Math.abs(total - 100) > TOLERANCE) problems.push(`The concentrate (${concentratePercent.toFixed(2)} %) and the other ingredients (${othersPercent!.toFixed(2)} %) add up to ${total.toFixed(2)} % w/w, not 100 %.`);
  return { concentratePercent, othersPercent, total, ok: problems.length === 0, problems };
}

// ---------------------------------------------------------------- 3.2.1 raw material specification

/** Specification of a raw material (3.2.1 and 3.4.1), kept on the material record. All text, as the supplier gives it. */
export interface MaterialSpec { purityText?: string; impurities?: string; method?: string; certificate?: string }
export const specComplete = (s: MaterialSpec | undefined): boolean => !!(s?.purityText?.trim() && s.impurities?.trim() && s.method?.trim() && s.certificate?.trim());

// ---------------------------------------------------------------- 3.2.2 finished product specification

export interface SpecRow { id: string; parameter: string; limit: string; method: string; result: string; date: string }
export const SPEC_SUGGESTIONS = ['Appearance', 'Colour', 'Odour', 'Density', 'Clarity', 'Flash point', 'Ethanol, % w/w'];
export const specRowProblems = (r: SpecRow): string[] => {
  const out: string[] = [];
  if (!r.parameter.trim()) out.push('A specification row has no parameter.');
  if (!r.limit.trim()) out.push(`${r.parameter || 'A specification row'} has no limit.`);
  if (!r.method.trim()) out.push(`${r.parameter || 'A specification row'} has no reference method.`);
  return out;
};

// ---------------------------------------------------------------- 3.2.3 stability

export interface StabilityCheckpoint { id: string; label: string; date: string; result: string }
export type DurabilityChoice = 'minimum-durability' | 'pao';
export interface StabilityStudy {
  conditions?: string;
  duration?: string;
  startDate?: string;
  /** inert container and final pack */
  containers?: string;
  checkpoints: StabilityCheckpoint[];
  /** the saved formula version the sample was made from, and its hash */
  formulaVersion?: number;
  formulaHash?: string;
  /** Article 19(1)(c): date of minimum durability, or the period after opening where durability exceeds 30 months */
  durability: { choice?: DurabilityChoice; value?: string; justification?: string };
  /** result of a preservative efficacy study, only if one was done */
  preservativeEfficacy?: string;
}
export const emptyStability = (): StabilityStudy => ({ checkpoints: [], durability: {} });

export type StabilityMatch = 'no-study' | 'no-version' | 'same' | 'different-formula' | 'unsaved-edits';
/** Does the tested formula equal the one now in the working copy? The comparison is on the saved version number and its hash. */
export function stabilityMatch(s: StabilityStudy, current: { number?: number; hash?: string; unsavedEdits: boolean }): StabilityMatch {
  if (!s.conditions && !s.checkpoints.length && s.formulaVersion === undefined) return 'no-study';
  if (s.formulaVersion === undefined || !s.formulaHash) return 'no-version';
  if (current.number === undefined || current.hash === undefined) return 'different-formula';
  if (s.formulaHash !== current.hash) return 'different-formula';
  return current.unsavedEdits ? 'unsaved-edits' : 'same';
}
export function stabilityRecorded(s: StabilityStudy): boolean {
  return !!(s.conditions?.trim() && s.duration?.trim() && s.containers?.trim() && s.checkpoints.some((c) => c.result.trim()) && s.formulaVersion !== undefined && s.formulaHash);
}
export const durabilityRecorded = (s: StabilityStudy): boolean => !!(s.durability.choice && s.durability.value?.trim() && s.durability.justification?.trim());

// ---------------------------------------------------------------- 3.3 microbiological quality

/** The three product categories of Decision 2013/674/EU, section 3.3.2. */
export type MicroCategory = 'low-risk' | 'single-use' | 'other';
export const MICRO_CATEGORIES: MicroCategory[] = ['low-risk', 'single-use', 'other'];
/** Threshold of the Decision's example: an alcohol content above 20 %. */
export const ETHANOL_LOW_RISK_ABOVE = 20;

/** NoG 12 Table A.9 (p.149), from EN ISO 17516:2014. The organisms and the limits as printed. */
export const MICRO_LIMITS: { organism: string; sensitive: string; other: string }[] = [
  { organism: 'Total aerobic mesophilic microorganisms (bacteria plus yeast and mould)', sensitive: '1 x 10^2 CFU per g or ml (out of limit if above 200)', other: '1 x 10^3 CFU per g or ml (out of limit if above 2 000)' },
  { organism: 'Escherichia coli', sensitive: 'Absence in 1 g or 1 ml', other: 'Absence in 1 g or 1 ml' },
  { organism: 'Pseudomonas aeruginosa', sensitive: 'Absence in 1 g or 1 ml', other: 'Absence in 1 g or 1 ml' },
  { organism: 'Staphylococcus aureus', sensitive: 'Absence in 1 g or 1 ml', other: 'Absence in 1 g or 1 ml' },
  { organism: 'Candida albicans', sensitive: 'Absence in 1 g or 1 ml', other: 'Absence in 1 g or 1 ml' },
];

export interface MicroResult { id: string; organism: string; result: string; date: string }
export interface MicroRecord {
  category?: MicroCategory;
  /** the scientific justification the Decision asks for in every category; the assessor validates it in Part B */
  justification?: string;
  /** microbiological quality of the raw materials (3.3.1) */
  rawMaterialNote?: string;
  /** results of the preservation challenge test, when one is needed */
  challengeTest?: string;
  finishedProductResults: MicroResult[];
  /** the owner's reference to a good manufacturing practice statement; no content of the standard is held */
  gmpNote?: string;
}
export const emptyMicro = (): MicroRecord => ({ finishedProductResults: [] });

/** What the chosen category needs, as plain facts the page words. */
export function microNeeds(m: MicroRecord, ethanolPercent: number | undefined): { challengeTest: boolean; finishedProductTests: boolean; ethanolAbove20?: boolean; categoryMismatch?: string } {
  const above = ethanolPercent === undefined ? undefined : ethanolPercent > ETHANOL_LOW_RISK_ABOVE;
  const cat = m.category;
  const out = { challengeTest: cat === 'other', finishedProductTests: cat === 'single-use' || cat === 'other', ethanolAbove20: above } as { challengeTest: boolean; finishedProductTests: boolean; ethanolAbove20?: boolean; categoryMismatch?: string };
  if (cat === 'low-risk' && above === false) out.categoryMismatch = `Ethanol is ${ethanolPercent} % w/w, not above ${ETHANOL_LOW_RISK_ABOVE} %: the alcohol example of the low-risk category does not apply; another reason for low risk would need its own justification.`;
  if (cat === 'low-risk' && above === undefined) out.categoryMismatch = 'The ethanol content of the finished product is not recorded.';
  return out;
}
export function microRecorded(m: MicroRecord, ethanolPercent: number | undefined): boolean {
  if (!m.category || !m.justification?.trim()) return false;
  const n = microNeeds(m, ethanolPercent);
  if (m.category === 'low-risk') return true;
  if (n.challengeTest && !m.challengeTest?.trim()) return false;
  if (n.finishedProductTests && !m.finishedProductResults.some((r) => r.result.trim())) return false;
  return true;
}

// ---------------------------------------------------------------- 3.4.3 packaging

export interface PackagingComponent {
  id: string;
  /** bottle, pump, cap, gasket, label, box */
  component: string;
  material: string;
  supplier: string;
  declarationNote: string;
  /** attachment kept in this browser only */
  fileRef?: string;
  fileName?: string;
  /** evidence of migration or interaction with the formulation */
  migration: string;
  lightProtection: '' | 'yes' | 'no' | 'not-relevant';
}
export const PACKAGING_SUGGESTIONS = ['Bottle', 'Spray pump', 'Cap', 'Gasket'];
export const packagingComplete = (c: PackagingComponent): boolean => !!(c.component.trim() && c.material.trim() && c.supplier.trim() && (c.fileRef || c.declarationNote.trim()) && c.migration.trim() && c.lightProtection);

// ---------------------------------------------------------------- 3.4.2 technical unavoidability

/** Evidence for a prohibited substance or an IFRA prohibition that the assessor justified. Keyed by the finding key (Annex II entry or IFRA standard id). */
export interface Unavoidability { evidence: string; alara: string }
export const unavoidabilityComplete = (u: Unavoidability | undefined): boolean => !!(u?.evidence.trim() && u.alara.trim());

// ---------------------------------------------------------------- 3.5 and 3.6 use

export type MisuseKey = 'ingestion' | 'eyes' | 'children' | 'ignition';
export const MISUSE_KEYS: MisuseKey[] = ['ingestion', 'eyes', 'children', 'ignition'];
export interface MisuseEntry { description?: string; /** id of a warning of the label module, or 'none' with the reason in the description */ warning?: string }
export interface UseRecord {
  intended?: string;
  foreseeable?: string;
  misuse: Record<MisuseKey, MisuseEntry>;
  /** the parameters of 3.6 (a) to (g) */
  conditions: { productType?: string; area?: string; amountPerApplication?: string; durationFrequency?: string; routes?: string; targetGroup?: string; particleSize?: string };
  artworkNote?: string;
  artworkRef?: string;
  artworkName?: string;
}
export const emptyUse = (): UseRecord => ({ misuse: { ingestion: {}, eyes: {}, children: {}, ignition: {} }, conditions: {} });
export const CONDITION_KEYS = ['productType', 'area', 'amountPerApplication', 'durationFrequency', 'routes', 'targetGroup', 'particleSize'] as const;
export function isUseRecorded(u: UseRecord): boolean {
  return !!(u.intended?.trim() && u.foreseeable?.trim() && MISUSE_KEYS.every((k) => u.misuse[k].description?.trim() && u.misuse[k].warning) && CONDITION_KEYS.every((k) => u.conditions[k]?.trim()));
}

// ---------------------------------------------------------------- 3.8.2 toxicological profile matrix

/** The endpoints of Decision 2013/674/EU section 3.8.2, in the printed order and wording. */
export const ENDPOINTS: { id: string; label: string }[] = [
  { id: 'e1', label: 'acute toxicity via relevant routes of exposure' },
  { id: 'e2', label: 'irritation and corrosivity' },
  { id: 'e3', label: 'skin irritation and skin corrosivity' },
  { id: 'e4', label: 'mucous membrane irritation (eye irritation)' },
  { id: 'e5', label: 'skin sensitisation' },
  { id: 'e6', label: 'dermal/percutaneous absorption' },
  { id: 'e7', label: 'repeated dose toxicity (normally 28- or 90-day studies)' },
  { id: 'e8', label: 'mutagenicity/genotoxicity' },
  { id: 'e9', label: 'carcinogenicity' },
  { id: 'e10', label: 'reproduction toxicity' },
  { id: 'e11', label: 'toxicokinetics (ADME studies)' },
  { id: 'e12', label: 'photo-induced toxicity' },
];
export type CellState = 'missing' | 'data' | 'not-relevant' | 'ifra';
export interface MatrixCell {
  state: CellState;
  /** data: the source, with page */
  source?: string;
  /** not relevant: the mandatory justification */
  justification?: string;
  /** addressed by an IFRA Standard: only the assessor chooses this. The standard id and the link to the certificate. */
  ifraStandard?: string;
  certificateLink?: string;
}
export type Matrix = Record<string, Record<string, MatrixCell>>;
export const cellOf = (m: Matrix, cas: string, endpoint: string): MatrixCell => m[cas]?.[endpoint] ?? { state: 'missing' };
/** Why a cell is not valid, or undefined. A cell that is not valid counts as missing. */
export function cellProblem(c: MatrixCell): string | undefined {
  if (c.state === 'data' && !c.source?.trim()) return 'Data needs its source.';
  if (c.state === 'not-relevant' && !c.justification?.trim()) return 'Not relevant needs a justification.';
  if (c.state === 'ifra' && (!c.ifraStandard?.trim() || !c.certificateLink?.trim())) return 'An IFRA Standard needs its id and a link to the certificate.';
  return undefined;
}
export const effectiveState = (c: MatrixCell): CellState => (c.state !== 'missing' && cellProblem(c) ? 'missing' : c.state);
export function matrixSummary(casList: string[], m: Matrix): { cells: number; data: number; notRelevant: number; ifra: number; missing: number } {
  const out = { cells: casList.length * ENDPOINTS.length, data: 0, notRelevant: 0, ifra: 0, missing: 0 };
  for (const cas of casList) for (const e of ENDPOINTS) {
    const s = effectiveState(cellOf(m, cas, e.id));
    if (s === 'data') out.data++; else if (s === 'not-relevant') out.notRelevant++; else if (s === 'ifra') out.ifra++; else out.missing++;
  }
  return out;
}

// ---------------------------------------------------------------- 3.9 undesirable effects

export type Causality = 'very-likely' | 'likely' | 'not-clearly-attributable' | 'unlikely';
export const CAUSALITY: Causality[] = ['very-likely', 'likely', 'not-clearly-attributable', 'unlikely'];
export interface UndesirableEffect {
  id: string;
  date: string;
  description: string;
  batch?: string;
  causality: Causality;
  serious: boolean;
  /** serious effects: date notified to the competent authority and the form (kept in this browser only) */
  notifiedOn?: string;
  notifiedFileRef?: string;
  notifiedFileName?: string;
  /** date the entry was made; used for the banner "new since the review" */
  addedOn: string;
}
export interface EffectsRecord { firstSaleDate?: string; /** date on which the owner stated that none was reported so far */ noneReportedOn?: string; entries: UndesirableEffect[] }
export const emptyEffects = (): EffectsRecord => ({ entries: [] });
export function effectProblems(e: Partial<UndesirableEffect>): string[] {
  const out: string[] = [];
  if (!e.date) out.push('Date of the effect is required.');
  if (!e.description?.trim()) out.push('A description is required.');
  if (!e.causality) out.push('The causality assessment is required.');
  if (e.serious && !e.notifiedOn) out.push('A serious undesirable effect needs the date it was notified to the competent authority (Article 23).');
  return out;
}
/** Counts per calendar year: all effects and the serious ones. */
export function effectsByYear(entries: UndesirableEffect[]): { year: string; total: number; serious: number }[] {
  const m = new Map<string, { total: number; serious: number }>();
  for (const e of entries) { const y = e.date.slice(0, 4); const c = m.get(y) ?? { total: 0, serious: 0 }; c.total++; if (e.serious) c.serious++; m.set(y, c); }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([year, c]) => ({ year, ...c }));
}
/** Entries made after the date the assessor froze the review. */
export const effectsSince = (entries: UndesirableEffect[], date: string | undefined): UndesirableEffect[] => (date ? entries.filter((e) => e.addedOn > date) : []);

// ---------------------------------------------------------------- 3.10 other information

export interface OtherInfo {
  /** Article 11(2)(e): 'none-known' (from supplier declarations) or 'performed' (with details) */
  animalTesting?: 'none-known' | 'performed';
  animalDetails?: string;
  animalConfirmedOn?: string;
  supplierAssessments?: string;
  other?: string;
}
export const otherInfoRecorded = (o: OtherInfo): boolean => !!(o.animalTesting && o.animalConfirmedOn && (o.animalTesting === 'none-known' || o.animalDetails?.trim()));

// ---------------------------------------------------------------- the whole record and section status

export type PartASection = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7' | 'A8' | 'A9' | 'A10';
export const PART_A_SECTIONS: PartASection[] = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10'];
export type SectionState = 'provided' | 'justified' | 'missing';

export interface FinishedProduct {
  ingredients: ProductIngredient[];
  /** ethanol, % w/w of the finished product, as the CPNP notification asks (CPNP guide, Appendix, Rule 1) */
  ethanolPercent?: number;
  ethanolSource?: string;
  specs: SpecRow[];
  stability: StabilityStudy;
  micro: MicroRecord;
  packaging: PackagingComponent[];
  unavoidable: Record<string, Unavoidability>;
  use: UseRecord;
  matrix: Matrix;
  /** a section the owner or assessor marks "not relevant", with the justification Part A must carry and Part B repeat */
  notRelevant: Partial<Record<PartASection, string>>;
  other: OtherInfo;
  /** the undesirable effects log: not part of the input hash, see report.ts */
  effects: EffectsRecord;
  /** free notes: not part of the input hash */
  notes: string;
}

export const emptyProduct = (): FinishedProduct => ({
  ingredients: [], specs: [], stability: emptyStability(), micro: emptyMicro(), packaging: [], unavoidable: {}, use: emptyUse(), matrix: {}, notRelevant: {}, other: {}, effects: emptyEffects(), notes: '',
});

/** Fill the parts an older project does not have. */
export function normaliseProduct(p: Partial<FinishedProduct> | undefined): FinishedProduct {
  const e = emptyProduct();
  const x = p ?? {};
  return {
    ...e, ...x,
    stability: { ...e.stability, ...x.stability, checkpoints: x.stability?.checkpoints ?? [], durability: x.stability?.durability ?? {} },
    micro: { ...e.micro, ...x.micro, finishedProductResults: x.micro?.finishedProductResults ?? [] },
    use: { ...e.use, ...x.use, misuse: { ...e.use.misuse, ...x.use?.misuse }, conditions: { ...x.use?.conditions } },
    effects: { ...e.effects, ...x.effects, entries: x.effects?.entries ?? [] },
    other: { ...x.other },
    notRelevant: { ...x.notRelevant },
  };
}

/** The product data without what must not make issued reports outdated: the undesirable effects log and the free notes. */
export function hashableProduct(p: FinishedProduct): Omit<FinishedProduct, 'effects' | 'notes'> {
  const { effects: _e, notes: _n, ...rest } = p;
  return rest;
}

/**
 * Status of one section. 'provided' means the records the Decision asks for are present, never that they are adequate.
 * A section marked not relevant needs a justification; without one it stays missing.
 */
export function resolveSection(section: PartASection, provided: boolean, p: FinishedProduct): { state: SectionState; justification?: string } {
  const j = p.notRelevant[section]?.trim();
  if (provided) return { state: 'provided' };
  if (j) return { state: 'justified', justification: j };
  return { state: 'missing' };
}
