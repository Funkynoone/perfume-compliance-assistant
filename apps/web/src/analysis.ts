import {
  DEFAULT_COVERAGE_THRESHOLD, allergenByEntry, annexCheck, annexSummary, buildAnnexIndex, compositionStatus, computeFormula, exposureProblems, identityVerified, ifraCheck, isProvisional, readiness, legalLimits, matchFormula, mosTable, needsComposition,
  emptyProduct, parseFormula, rollup, SCCS_DEFAULTS, toRollupLibrary, whatIfReductions,
  type AllergenEntry, type AnnexIndex, type DermalAbsEntry, type FinishedProduct, type InhalationEntry, type EuAnnexEntry, type ExposureSettings, type IfraStandard, type LegalLimit, type LimitTarget, type MaterialRecord, type NcsRecord, type SchiffBase, type SubstanceEntry, type ToxEntry, type TtcEntry,
} from '@pc/engine';

export interface Project {
  name: string;
  formulaText: string;
  concentrateShare: number; // fraction of finished product
  mode: 'as-weighed' | 'pure-only';
  /** the materials of the current formula, one entry per distinct identity */
  materials: MaterialRecord[];
  /** entries the current formula does not use, with everything they hold: supplier, documents, SDS data, compositions. Hidden; restored when a line matches. */
  archive: MaterialRecord[];
  tox: ToxEntry[];
  /** records of the finished product for Part A sections 1 to 5, 8, 9 and 10 (Prompt 13, step 3) */
  product: FinishedProduct;
  /** measured dermal absorption (ug/cm2) by CAS, entered by the assessor; used by NoG equation (4) */
  dermalAbs?: DermalAbsEntry[];
  /** inhalation exposure (SEDinh) calculated by the assessor, by CAS; recorded and shown, used in no margin of safety */
  inhalation?: InhalationEntry[];
  /** TTC decisions by the assessor (class, justification, criteria) */
  ttc: TtcEntry[];
  /** date the assessor marked a substance's literature as read, by CAS */
  toxRead: Record<string, string>;
  /** the exposure source picked from the list, if any */
  exposureSourceId?: string;
  exposure: ExposureSettings;
  /** assessor review state keyed by decision point id. Only the assessor sets these. */
  review: Record<string, ReviewEntry>;
  assessorName: string;
  /** input hash recorded when the assessor froze her review; later changes flag the reports as outdated */
  snapshot?: { hash: string; date: string; assessor: string };
  /** assessor justifications for Annex II findings (trace or impurity), keyed by finding key such as II-1137 */
  annexJustifications: Record<string, string>;
  /** saved formula versions, oldest first; the working copy is based on `currentVersion` */
  versions: FormulaVersion[];
  currentVersion: number;
  /** date the owner marked the formula ready for assessor review; only counts while no material is blocking */
  /** share of a natural, mixture or base that listed constituents must cover before its composition can be accepted (default 0.9) */
  coverageThreshold?: number;
  readyOn?: string;
  /** sender details for supplier requests */
  sender?: { name: string; company: string };
}

export interface IssuedReport { doc: string; title: string; date: string; inputHash: string; version: number }

/** A saved state of the formula. Reports and the assessor review belong to one version. */
export interface FormulaVersion {
  number: number;
  date: string;
  /** the author's note */
  note: string;
  /** SHA-256 of the normalised formula inputs */
  hash: string;
  /** normalised formula inputs, compared to detect unsaved edits */
  formulaKey: string;
  formulaText: string;
  concentrateShare: number;
  mode: 'as-weighed' | 'pure-only';
  parent?: number;
  /** review state archived when the next version was created */
  review?: Record<string, ReviewEntry>;
  assessorName?: string;
  snapshot?: { hash: string; date: string; assessor: string };
  issued: IssuedReport[];
}

export interface ReviewEntry {
  reviewed: boolean;
  note: string;
  reviewedOn?: string;
  /** fingerprint of the decision text when it was ticked */
  fingerprint?: string;
}

export interface AnnexPack {
  version: string;
  regulation: string;
  celex: string;
  consolidationDate: string;
  sourceUrl: string;
  humanUrl: string;
  retrieved: string;
  sourceSha256: string;
  /** true only when every annex was imported and its entry count matched the independent scan */
  complete: boolean;
  counts: Record<string, { entries: number }>;
  records: EuAnnexEntry[];
}

export interface Packs {
  ifra: { version: string; sourceSha256: string; records: IfraStandard[] };
  allergens: { version: string; sourceSha256: string; records: AllergenEntry[]; leaveOnThreshold: number; rinseOffThreshold?: number };
  annexes: AnnexPack;
  /** official Dutch text of the Annex III to VI wording and 'Other' columns, for the bilingual label */
  annexesNl?: { version?: string; language: 'nl'; celex: string; consolidationDate: string; sourceSha256: string; records: { annex: string; ref: string; name: string; other: string[]; wording: string[] }[] };
  substances: { version: string; sha256: string; records: SubstanceEntry[] };
  /** IFRA Annex on contributions from other sources: typical levels in naturals, Schiff bases */
  ncs?: { version: string; sourceSha256: string; ncs: NcsRecord[]; schiff: SchiffBase[] };
}

export const emptyProject = (): Project => ({
  name: 'Untitled fragrance', formulaText: '', concentrateShare: 0.15, mode: 'as-weighed', materials: [], archive: [], tox: [], product: emptyProduct(), ttc: [], toxRead: {}, review: {}, assessorName: '', annexJustifications: {}, versions: [], currentVersion: 0,
  exposure: { ...SCCS_DEFAULTS, sources: { ...SCCS_DEFAULTS.sources } },
});

const indexCache = new WeakMap<object, AnnexIndex>();
const annexIndex = (a: AnnexPack) => { let i = indexCache.get(a); if (!i) { i = buildAnnexIndex(a.records); indexCache.set(a, i); } return i; };

export type Stricter = 'eu' | 'ifra' | 'same';
const strictest = (ls: LegalLimit[]): LegalLimit | undefined =>
  ls.filter((l) => l.cap !== undefined).sort((a, b) => a.cap! - b.cap!)[0] ?? ls[0];

/** "Annex check: full, N entries, regulation consolidated on DATE", or partial when anything could not be imported. */
export function annexStatusLine(p: AnnexPack): { full: boolean; text: string } {
  const entries = Object.values(p.counts ?? {}).reduce((a, c) => a + c.entries, 0);
  const annexesPresent = ['II', 'III', 'IV', 'V', 'VI'].every((a) => (p.counts?.[a]?.entries ?? 0) > 0);
  const full = p.complete === true && annexesPresent && entries === p.records.length;
  return { full, text: `Annex check: ${full ? 'full' : 'partial'}, ${p.records.length} entries, regulation consolidated on ${p.consolidationDate}` };
}

export function analyse(p: Project, packs: Packs) {
  const { lines, rejected } = parseFormula(p.formulaText);
  const totals = computeFormula(lines, p.concentrateShare, p.mode);
  const lib = toRollupLibrary(lines, p.materials, packs.ncs?.schiff);
  const roll = rollup(totals, lib); // typical values: label list, completeness
  // worst case: every constituent at the top of its range. Limit checks, margins of safety and the what-if helper use this.
  const libMax = toRollupLibrary(lines, p.materials, packs.ncs?.schiff, 'max');
  const rollMax = rollup(totals, libMax);
  const allergensTyp = allergenByEntry(roll, packs.allergens.records, packs.allergens.leaveOnThreshold);
  const allergensMax = allergenByEntry(rollMax, packs.allergens.records, packs.allergens.leaveOnThreshold);
  const allergens = [...new Set([...allergensTyp, ...allergensMax].map((r) => r.entry))].map((entry) => {
    const t = allergensTyp.find((r) => r.entry === entry);
    const m = allergensMax.find((r) => r.entry === entry);
    const base = t ?? { ...m!, level: 0, declare: false };
    return { ...base, levelMax: m?.level ?? base.level, declareWorstCase: m?.declare ?? base.declare };
  }).sort((a, b2) => a.inci.localeCompare(b2.inci));
  const mos = mosTable(rollMax, p.tox, p.exposure, p.ttc, { dermalAbs: p.dermalAbs, inhalation: p.inhalation });
  const exposureIssues = exposureProblems(p.exposure);
  const { unmatched, matched } = matchFormula(lines, p.materials);
  // identified naturals, mixtures and bases without a constituent table: identity known, contribution unknown
  const constituentsUnknown = [...new Set(matched.filter((m) => m.material.type !== 'single' && !m.material.constituents.length).map((m) => m.line.name))];
  const notChecked = [...new Set([...roll.unidentified, ...unmatched.map((l) => l.name)])].filter((n) => !constituentsUnknown.includes(n));
  const incompleteNames = roll.incomplete;
  // naturals whose constituents are IFRA typical levels chosen by the assessor, not supplier analysis
  const typicalLevels = [...new Set(matched.filter((m) => m.material.constituents.some((c) => c.source === 'ifra-annex-typical')).map((m) => `${m.line.name} (${m.material.typicalLevelsFrom ?? 'IFRA Annex'})`))];
  // naturals, mixtures and bases: the results are minimums until each has an accepted composition covering enough of its weight
  const coverageThreshold = p.coverageThreshold ?? DEFAULT_COVERAGE_THRESHOLD;
  const composition = [...new Map(matched.map((m) => [m.material.id, m.material])).values()].filter(needsComposition).map((m) => compositionStatus(m, coverageThreshold));
  const compositionPending = composition.filter((c) => c.state !== 'accepted').map((c) => c.name);
  const allergensAreMinimums = notChecked.length > 0 || compositionPending.length > 0;

  // EU annexes: matched by CAS, then EC number, then exact name
  const identity = (cas: string) => {
    const ms = p.materials.filter((m) => m.cas === cas);
    return { ec: [...new Set(ms.flatMap((m) => m.ec ?? []))], names: [...new Set(ms.flatMap((m) => [m.name, m.inci, ...m.aliases]).filter((x): x is string => !!x))] };
  };
  const annex = annexCheck(rollMax, { index: annexIndex(packs.annexes), identity, justifications: p.annexJustifications });
  const annexTyp = new Map(annexCheck(roll, { index: annexIndex(packs.annexes), identity, justifications: p.annexJustifications }).map((f) => [f.key, f.level]));
  const legal = legalLimits(annex);
  const annexInfo = { ...annexStatusLine(packs.annexes), summary: annexSummary(annex), cannotCheck: [...notChecked, ...constituentsUnknown] };

  // identity not confirmed by a person: every result that rests on these materials is provisional
  const unconfirmedLines = new Set(matched.filter((m) => isProvisional(m.material)).map((m) => m.line.name));
  const unconfirmedMaterials = [...new Set(matched.filter((m) => isProvisional(m.material)).map((m) => m.material.name))];
  const provCas = new Set<string>();
  for (const [cas, v] of roll.byCas) if (v.contributors.some((c) => unconfirmedLines.has(c.material))) provCas.add(cas);
  const touchesProv = (cas: string[]) => cas.some((c) => provCas.has(c) && (roll.byCas.get(c)?.level ?? 0) > 0);

  // CAS not read from a supplier document: amber warning on every result that uses it
  const formulaMaterials = [...new Map(matched.map((m) => [m.material.id, m.material])).values()];
  const unverifiedLines = new Set(roll.unverified);
  const unverifiedMaterials = formulaMaterials.filter((m) => (m.cas || m.constituents.length) && !identityVerified(m)).map((m) => m.name);
  const unvCas = new Set<string>();
  for (const [cas, v] of roll.byCas) if (v.contributors.some((c) => unverifiedLines.has(c.material))) unvCas.add(cas);
  const touchesUnv = (cas: string[]) => cas.some((c) => unvCas.has(c) && (roll.byCas.get(c)?.level ?? 0) > 0);
  const ready = readiness(formulaMaterials);

  const ifraTyp = new Map(ifraCheck(roll, packs.ifra.records, p.annexJustifications).map((r) => [r.id, r.level]));
  const ifra = ifraCheck(rollMax, packs.ifra.records, p.annexJustifications)
    .filter((r) => r.level > 0)
    .sort((a, b) => (b.utilisation ?? -1) - (a.utilisation ?? -1))
    .map((r) => {
      const std = packs.ifra.records.find((s) => s.id === r.id);
      const cas = std?.cas ?? [];
      const lim = strictest(cas.map((c) => legal.get(c)).filter((x): x is LegalLimit => !!x));
      const stricter: Stricter | undefined = lim?.cap !== undefined && r.limit !== undefined ? (lim.cap < r.limit ? 'eu' : lim.cap > r.limit ? 'ifra' : 'same') : undefined;
      // the EU Annex cap that applies to this substance is exceeded, whatever IFRA says
      const euExceeded = lim?.cap !== undefined && r.level > lim.cap;
      return { ...r, levelTypical: ifraTyp.get(r.id) ?? 0, provisional: touchesProv(cas), unverified: touchesUnv(cas), legal: lim, stricter, euExceeded };
    });
  const annexP = annex.map((f) => ({ ...f, levelTypical: annexTyp.get(f.key) ?? 0, provisional: f.matchedCas.some((h) => provCas.has(h.cas)), unverified: f.matchedCas.some((h) => unvCas.has(h.cas)) }));
  const allergensP = allergens.map((r) => ({
    ...r,
    provisional: r.contributors.some((c) => provCas.has(c.cas)),
    unverified: r.contributors.some((c) => unvCas.has(c.cas)),
    legal: strictest([...new Set(r.contributors.map((c) => c.cas))].map((c) => legal.get(c)).filter((x): x is LegalLimit => !!x)),
  }));
  // what-if: every limit the formula is held to, EU Annex caps and IFRA Category 4
  const targets: LimitTarget[] = [
    ...ifra.filter((r) => r.limit !== undefined).map((r) => ({ id: r.id, label: r.title, cas: packs.ifra.records.find((s) => s.id === r.id)?.cas ?? [], limit: r.limit!, source: `IFRA ${r.id.replace('IFRA_STD_', 'STD ')}, Category 4` })),
    ...annexP.filter((f) => f.cap !== undefined && (f.status === 'pass' || f.status === 'fail' || f.status === 'needs-decision')).map((f) => ({ id: f.key, label: f.names[0] ?? f.ref, cas: f.matchedCas.map((h) => h.cas), limit: f.cap!, source: `EU Annex ${f.annex} entry ${f.ref}, ${f.appliedScope ?? ''}`.replace(/, $/, '') })),
  ];
  const whatIf = whatIfReductions({ lines, lib: libMax, share: p.concentrateShare, mode: p.mode, targets });
  const mosP = mos.map((r) => ({ ...r, identityProvisional: provCas.has(r.cas), identityUnverified: unvCas.has(r.cas) }));
  return {
    whatIf, mos: mosP, exposureIssues, lines, rejected, totals, roll, ifra, annex: annexP, annexInfo, allergens: allergensP, unmatched, notChecked, constituentsUnknown,
    incompleteNames, allergensAreMinimums, unconfirmedMaterials, typicalLevels,
    unverifiedMaterials, readiness: ready, formulaMaterials,
    rollMax, composition, compositionPending, coverageThreshold,
  };
}

export type Analysis = ReturnType<typeof analyse>;
