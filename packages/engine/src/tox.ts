import type { RollupResult } from './calc';
import { TTC_THRESHOLDS, validateTtc, type TtcEntry } from './ttc';

export type PodType = 'NOAEL' | 'LOAEL' | 'BMDL';
export type StudyRoute = 'oral' | 'dermal' | 'inhalation';
export const STUDY_ROUTES: StudyRoute[] = ['oral', 'dermal', 'inhalation'];
export type StudyDuration = '90-day' | '28-day' | 'chronic' | 'reproductive' | 'other';
export const STUDY_DURATION_LABEL: Record<StudyDuration, string> = {
  '90-day': '90-day repeated dose', '28-day': '28-day repeated dose', chronic: 'chronic', reproductive: 'reproductive or developmental', other: 'other',
};
export type OralAbsorptionBasis = 'poor-bioavailability' | 'measured';

/**
 * The internal dose (PoDsys) entered by the assessor directly, for any route. The software converts nothing: the value, its source and the written
 * justification are the assessor's. A result that uses it stays provisional until the assessor confirms it.
 */
export interface PodSysOverride {
  value: number; // mg/kg bw/day, internal dose
  source: string;
  justification: string;
  assessorConfirmed: boolean;
}

/** Point of departure, typed by the assessor. Never filled by the app. */
export interface ToxEntry {
  cas: string;
  podType: PodType;
  value: number; // mg/kg bw/day, the external dose of the study
  species?: string;
  /** free text of earlier versions; the route that counts is studyRoute */
  route?: string;
  /** route of the study. Absent in entries saved before this field existed: they load as "oral", flagged not confirmed. */
  studyRoute?: StudyRoute;
  /** false for an entry migrated from before studyRoute existed, until the assessor saves it */
  routeConfirmed?: boolean;
  studyDuration?: StudyDuration;
  /** dosing days per week of the study; 7 when absent. A PoD from 5 days a week is corrected by 5/7 (NoG 3-5.1.1.4, p.88). */
  dosingDaysPerWeek?: number;
  /** measured, or "poor bioavailability" 10 %, as a fraction. Absent: the NoG default of 50 % (3-5.1.2, p.89). */
  oralAbsorption?: number;
  oralAbsorptionBasis?: OralAbsorptionBasis;
  oralAbsorptionSource?: string;
  /** assessment factor for a LOAEL: 3 by default, up to 10 case by case (3-5.1.1.4, p.88). Another value needs factorJustification. */
  loaelFactor?: number;
  /** assessment factor for a 28-day study: 3 by default (p.88). Another value needs factorJustification. */
  durationFactor?: number;
  factorJustification?: string;
  podSysOverride?: PodSysOverride;
  study?: string;
  /** original document the value comes from (opinion, dossier, study report). Required. */
  sourceDocument: string;
  year?: number;
  page?: string;
  link?: string;
  enteredOn: string; // ISO date
  recheckBy?: string; // ISO date
  assessorConfirmed: boolean;
  notes?: string;
}

/** Absolute dermal absorption from an in-use assay, in ug/cm2, for the SED of equation (4) (NoG 3-3.5.4, pp.42 to 43). */
export interface DermalAbsEntry { cas: string; daaUgPerCm2: number; source: string; enteredOn: string; assessorConfirmed: boolean }

/** An inhalation SED the assessor worked out elsewhere. Recorded and shown only: the app has no inhalation model and uses it in no margin of safety. */
export interface InhalationEntry { cas: string; sedInhMgPerKgBwDay: number; source: string; enteredOn: string }

/** Exposure inputs with a citation for every number. Daily amount has no default: SCCS tables 3A/3B have no fine fragrance row. */
export interface ExposureSettings {
  dailyAmountG?: number;
  retention: number;
  absorption: number; // fraction
  bodyWeightKg: number;
  targetMos: number;
  sources: { dailyAmountG: string; retention: string; absorption: string; bodyWeightKg: string; targetMos: string };
  /** for the SED of equation (4): skin surface area treated and applications per day, each with its source */
  dermalStudy?: { ssaCm2?: number; perDay?: number; ssaSource: string; perDaySource: string };
  /** optional, off when absent: the dermal fraction of an ethanol-based spray, NoG Table 3A footnote 3, p.27 (Steiling et al., 2012). Multiplies the SED of the percentage method. */
  sprayFraction?: { value: number; source: string };
}

const NOG = 'SCCS Notes of Guidance, 12th revision (SCCS/1647/22, corrigendum 2)';
/** Page numbers are the printed numbers of the document (PDF page minus 4). */
export const SCCS_DEFAULTS: Pick<ExposureSettings, 'retention' | 'absorption' | 'bodyWeightKg' | 'targetMos' | 'sources'> = {
  retention: 1,
  absorption: 0.5,
  bodyWeightKg: 60,
  targetMos: 100,
  sources: {
    dailyAmountG: '',
    retention: `${NOG}, Table 3A, p.27: retention factor 1.00 for leave-on products`,
    absorption: `${NOG}, section 3-3.5.2, p.35: 50% default when no experimental dermal absorption data exist`,
    bodyWeightKg: `${NOG}, section 3-3.4.2, p.28: default human body weight 60 kg`,
    targetMos: `${NOG}, p.31 and section 3-5.1: a MoS below 100 calls for action`,
  },
};

export function normaliseUnit(u: string): string | null {
  const s = u.toLowerCase().replace(/\s+/g, '').replace(/bw/g, '');
  return ['mg/kg/day', 'mg/kg/d', 'mg/kgday'].includes(s) ? 'mg/kg bw/day' : null;
}

const NOG_PODSYS = `${NOG}, section 3-5.1.2, p.89`;
const NOG_FACTORS = `${NOG}, section 3-5.1.1.4, p.88`;

export interface ValidateOptions {
  /** the form requires the study duration; a bulk table may leave it out (the result is then provisional) */
  requireDuration?: boolean;
}

export function validateToxEntry(e: Partial<ToxEntry>, unit = 'mg/kg bw/day', opts: ValidateOptions = {}): string[] {
  const errors: string[] = [];
  if (normaliseUnit(unit) === null) errors.push(`Unit must be mg/kg bw/day, got "${unit}". Convert before entering.`);
  if (!(typeof e.value === 'number' && e.value > 0 && Number.isFinite(e.value))) errors.push('PoD value must be a number greater than 0.');
  if (!e.sourceDocument?.trim()) errors.push('Source document is required: cite the original study or opinion.');
  if (!e.podType) errors.push('PoD type (NOAEL, LOAEL or BMDL) is required.');
  if (!e.studyRoute || !STUDY_ROUTES.includes(e.studyRoute)) errors.push('Route of the study (oral, dermal or inhalation) is required.');
  if (opts.requireDuration !== false && !e.studyDuration) errors.push('Duration of the study is required (90-day, 28-day, chronic, reproductive or developmental, other).');
  if (e.dosingDaysPerWeek !== undefined && !(e.dosingDaysPerWeek >= 1 && e.dosingDaysPerWeek <= 7)) errors.push('Dosing days per week must be between 1 and 7.');
  if (e.oralAbsorption !== undefined) {
    if (!(e.oralAbsorption > 0 && e.oralAbsorption <= 1)) errors.push('Oral absorption must be a fraction above 0 and up to 1.');
    if (!e.oralAbsorptionBasis) errors.push('Oral absorption other than the 50 % default needs a basis: measured data, or evidence of poor oral bioavailability.');
    if (!e.oralAbsorptionSource?.trim()) errors.push('Oral absorption other than the 50 % default needs its source (the measured data, or the evidence of poor bioavailability).');
    if (e.oralAbsorptionBasis === 'poor-bioavailability' && e.oralAbsorption !== 0.1) errors.push('For poor oral bioavailability the NoG default is 10 % (0.1), p.89. Use "measured" for another value.');
  }
  const changed = (v: number | undefined) => v !== undefined && v !== 3;
  if (e.loaelFactor !== undefined && !(e.loaelFactor >= 1 && e.loaelFactor <= 10)) errors.push('The LOAEL factor is 3 by default and up to 10 case by case (NoG p.88).');
  if (e.durationFactor !== undefined && !(e.durationFactor >= 1 && e.durationFactor <= 10)) errors.push('The factor for a 28-day study is 3 by default (NoG p.88); it must be between 1 and 10.');
  if ((changed(e.loaelFactor) || changed(e.durationFactor)) && !e.factorJustification?.trim()) errors.push('An assessment factor other than the default of 3 needs a written justification.');
  if (e.podSysOverride) {
    const o = e.podSysOverride;
    if (!(o.value > 0 && Number.isFinite(o.value))) errors.push('The internal dose (PoDsys) must be a number greater than 0, in mg/kg bw/day.');
    if (!o.source?.trim()) errors.push('The internal dose (PoDsys) needs its source or calculation.');
    if (!o.justification?.trim()) errors.push('The internal dose (PoDsys) needs a written justification.');
  }
  return errors;
}

/**
 * Earlier entries have no study route. They load as "oral", flagged "route not confirmed". If their old free text names a dermal or an inhalation
 * study they load as that route instead (still flagged), because treating a dermal study as oral would halve its PoD without any basis.
 */
export function normaliseToxEntry(e: ToxEntry): ToxEntry & { studyRoute: StudyRoute; routeConfirmed: boolean } {
  if (e.studyRoute) return { ...e, studyRoute: e.studyRoute, routeConfirmed: e.routeConfirmed !== false };
  const t = (e.route ?? '').toLowerCase();
  const studyRoute: StudyRoute = /inhal/.test(t) ? 'inhalation' : /dermal|cutaneous|skin|topical/.test(t) ? 'dermal' : 'oral';
  return { ...e, studyRoute, routeConfirmed: false };
}
/** For loading a saved or imported project. */
export const migrateTox = (list: ToxEntry[] | undefined): ToxEntry[] => (list ?? []).map(normaliseToxEntry);

export function exposureProblems(x: ExposureSettings): string[] {
  const p: string[] = [];
  if (!(x.dailyAmountG && x.dailyAmountG > 0)) p.push('Daily amount applied (g/day) is not set. Fine fragrance has no default in the SCCS tables: enter a value and cite its source.');
  else if (!x.sources.dailyAmountG.trim()) p.push('Daily amount has no source citation.');
  if (!(x.retention > 0 && x.retention <= 1)) p.push('Retention must be in (0, 1].');
  if (!(x.absorption > 0 && x.absorption <= 1)) p.push('Dermal absorption must be in (0, 1].');
  if (!(x.bodyWeightKg > 0)) p.push('Body weight must be above 0.');
  if (!(x.targetMos > 0)) p.push('Target MoS must be above 0.');
  for (const k of ['retention', 'absorption', 'bodyWeightKg', 'targetMos'] as const) if (!x.sources[k].trim()) p.push(`${k} has no source citation.`);
  if (x.sprayFraction && !(x.sprayFraction.value > 0 && x.sprayFraction.value <= 1)) p.push('The dermal fraction of a spray must be in (0, 1].');
  if (x.sprayFraction && !x.sprayFraction.source.trim()) p.push('The dermal fraction of a spray has no source citation.');
  const d = x.dermalStudy;
  if (d && (d.ssaCm2 !== undefined || d.perDay !== undefined)) {
    if (!(d.ssaCm2 && d.ssaCm2 > 0)) p.push('Skin surface area for the dermal absorption equation is not set.');
    else if (!d.ssaSource.trim()) p.push('Skin surface area has no source citation.');
    if (!(d.perDay && d.perDay > 0)) p.push('Applications per day for the dermal absorption equation are not set.');
    else if (!d.perDaySource.trim()) p.push('Applications per day have no source citation.');
  }
  return p;
}

export type MosStatus = 'needs-exposure' | 'needs-data' | 'needs-decision' | 'pass' | 'fail' | 'ttc-below' | 'ttc-above';

/** Every step from the study PoD to the adjusted PoDsys, with its citation, so that a document can print the chain. */
export interface MosChain {
  podType: PodType;
  podValue: number;
  route: StudyRoute;
  study?: StudyDuration;
  /** how the external dose became an internal dose */
  step: { kind: 'oral-default' | 'oral-poor' | 'oral-measured' | 'override'; fraction?: number; podSys: number; citation: string };
  dosing: { days: number; factor: number; citation: string };
  loael: { applied: boolean; factor: number; citation: string };
  duration: { applied: boolean; factor: number; citation: string };
  podSysAdjusted: number;
  text: string;
}

export interface MosRow {
  cas: string;
  materials: string[];
  level: number;
  sed?: number;
  /** how the SED was calculated: equation (5) percentage method (default) or equation (4) from a dermal absorption assay */
  sedMethod?: 'percentage' | 'dermal-absorption-study';
  /** PoDsys (adjusted) that reaches the target MoS */
  podNeeded?: number;
  pod?: ToxEntry;
  route?: StudyRoute;
  routeConfirmed?: boolean;
  chain?: MosChain;
  /** why the software gives no number: a dermal or an inhalation study without an internal dose entered by the assessor */
  decisionReason?: string;
  ttc?: TtcEntry;
  /** SED divided by the TTC threshold, both in ug/kg bw/day (below 1 means under the threshold) */
  ttcRatio?: number;
  /** an inhalation SED the assessor recorded; shown, never used in a margin of safety */
  sedInh?: InhalationEntry;
  mos?: number;
  status: MosStatus;
  /** true when the result rests on something the assessor has not confirmed */
  provisional: boolean;
  provisionalReasons: string[];
}

const num3 = (x: number) => +x.toPrecision(4);

/** The chain from a study PoD to an adjusted PoDsys, or the reason why the app gives no number. */
export function podChain(raw: ToxEntry): { chain?: MosChain; decision?: string; reasons: string[]; route: StudyRoute; routeConfirmed: boolean } {
  const e = normaliseToxEntry(raw);
  const reasons: string[] = [];
  if (!e.assessorConfirmed) reasons.push('PoD not confirmed by the assessor');
  if (!e.routeConfirmed) reasons.push(`route not confirmed: this entry was saved before the study route was recorded and is read as "${e.studyRoute}"`);
  if (!e.studyDuration) reasons.push('study duration not recorded: a 28-day study needs a factor of 3');
  const days = e.dosingDaysPerWeek ?? 7;
  let step: MosChain['step'] | undefined;
  if (e.podSysOverride) {
    step = { kind: 'override', podSys: e.podSysOverride.value, citation: `internal dose entered by the assessor: ${e.podSysOverride.source}. Justification: ${e.podSysOverride.justification}` };
    if (!e.podSysOverride.assessorConfirmed) reasons.push('internal dose (PoDsys) entered by the assessor, not yet confirmed');
  } else if (e.studyRoute === 'oral') {
    if (e.oralAbsorption !== undefined) {
      const kind = e.oralAbsorptionBasis === 'poor-bioavailability' ? 'oral-poor' : 'oral-measured';
      step = { kind, fraction: e.oralAbsorption, podSys: e.value * e.oralAbsorption, citation: `${kind === 'oral-poor' ? 'default of 10 % for poor oral bioavailability' : 'measured oral absorption'} (${NOG_PODSYS}); source: ${e.oralAbsorptionSource ?? 'not stated'}` };
    } else step = { kind: 'oral-default', fraction: 0.5, podSys: e.value * 0.5, citation: `default 50 % oral absorption, PoDsys = PoD divided by 2 (${NOG_PODSYS})` };
  } else {
    const what = e.studyRoute === 'dermal'
      ? 'A dermal study. The NoG gives no rule for turning its PoD into a PoDsys (3-5.1.2, p.88 to 89, is about oral studies only; p.67 says only that good dermal studies are taken into consideration).'
      : 'An inhalation study. The NoG gives no rule here; its only inhalation default is a factor of 29 for oral to inhalation extrapolation (p.89), which the app does not apply.';
    return { decision: `${what} Enter the internal dose (PoDsys) with its source and a written justification, or decide otherwise. No margin of safety is calculated.`, reasons, route: e.studyRoute, routeConfirmed: e.routeConfirmed };
  }
  const dosingFactor = days / 7;
  const loaelApplied = e.podType === 'LOAEL';
  const loaelFactor = loaelApplied ? (e.loaelFactor ?? 3) : 1;
  const durApplied = e.studyDuration === '28-day';
  const durFactor = durApplied ? (e.durationFactor ?? 3) : 1;
  const adjusted = (step.podSys * dosingFactor) / loaelFactor / durFactor;
  const parts = [
    `${e.podType} ${num3(e.value)} mg/kg bw/d (${e.studyRoute}${e.studyDuration ? `, ${STUDY_DURATION_LABEL[e.studyDuration]}` : ''})`,
    step.kind === 'override' ? `internal dose entered by the assessor ${num3(step.podSys)}` : `x ${step.fraction} absorption = PoDsys ${num3(step.podSys)}`,
    `x dosing ${days}/7`,
    `/ LOAEL factor ${loaelApplied ? loaelFactor : 'not applied'}`,
    `/ 28-day factor ${durApplied ? durFactor : 'not applied'}`,
    `= adjusted PoDsys ${num3(adjusted)} mg/kg bw/d`,
  ];
  return {
    chain: {
      podType: e.podType, podValue: e.value, route: e.studyRoute, study: e.studyDuration, step,
      dosing: { days, factor: dosingFactor, citation: `${NOG_FACTORS}: a PoD from a 5 day week is corrected by 5/7` },
      loael: { applied: loaelApplied, factor: loaelFactor, citation: `${NOG_FACTORS}: LOAEL used instead of NOAEL or BMDL, factor 3, up to 10 case by case${e.factorJustification && loaelApplied && loaelFactor !== 3 ? `; justification: ${e.factorJustification}` : ''}` },
      duration: { applied: durApplied, factor: durFactor, citation: `${NOG_FACTORS}: 28-day study when no 90-day study exists, factor 3${e.factorJustification && durApplied && durFactor !== 3 ? `; justification: ${e.factorJustification}` : ''}` },
      podSysAdjusted: adjusted, text: parts.join(' '),
    },
    reasons, route: e.studyRoute, routeConfirmed: e.routeConfirmed,
  };
}

/** SED = level x amount x 1000 x retention x absorption (x spray fraction) / bw (equation 5 in mg/kg bw/day); or equation (4) when a dermal absorption assay is recorded. */
export function mosTable(roll: RollupResult, tox: ToxEntry[], x: ExposureSettings, ttc: TtcEntry[] = [], extras: { dermalAbs?: DermalAbsEntry[]; inhalation?: InhalationEntry[] } = {}): MosRow[] {
  const ok = exposureProblems(x).length === 0;
  const rows: MosRow[] = [];
  for (const [cas, v] of roll.byCas) {
    if (v.level <= 0) continue;
    const pod = tox.find((t) => t.cas === cas);
    const t = ttc.find((e) => e.cas === cas && validateTtc(e).length === 0);
    const sedInh = extras.inhalation?.find((i) => i.cas === cas);
    const row: MosRow = { cas, materials: [...new Set(v.contributors.map((c) => c.material))], level: v.level, pod, ttc: t, sedInh, status: 'needs-exposure', provisional: false, provisionalReasons: [] };
    const daa = extras.dermalAbs?.find((d) => d.cas === cas);
    const d = x.dermalStudy;
    if (daa && d?.ssaCm2 && d.perDay && x.bodyWeightKg > 0) {
      row.sed = (daa.daaUgPerCm2 * 1e-3 * d.ssaCm2 * d.perDay) / x.bodyWeightKg; // equation (4): mg/kg bw/day
      row.sedMethod = 'dermal-absorption-study';
    } else if (x.dailyAmountG && x.dailyAmountG > 0 && x.bodyWeightKg > 0) {
      row.sed = (v.level * x.dailyAmountG * 1000 * x.retention * x.absorption * (x.sprayFraction?.value ?? 1)) / x.bodyWeightKg;
      row.sedMethod = 'percentage';
    }
    if (ok && row.sed !== undefined) {
      if (daa && row.sedMethod === 'dermal-absorption-study' && !daa.assessorConfirmed) row.provisionalReasons.push('dermal absorption (ug/cm2) not confirmed by the assessor');
      if (!pod && t) {
        // TTC is a screen, never a pass: SCCS does not accept it alone for substances regulated under the Cosmetic Regulation
        row.ttcRatio = (row.sed * 1000) / TTC_THRESHOLDS[t.cramer].ugPerKgBwDay;
        row.status = row.ttcRatio <= 1 ? 'ttc-below' : 'ttc-above';
        if (!t.assessorConfirmed) row.provisionalReasons.push('TTC choice not confirmed by the assessor');
      } else if (!pod) row.status = 'needs-data';
      else {
        const c = podChain(pod);
        row.route = c.route;
        row.routeConfirmed = c.routeConfirmed;
        row.provisionalReasons.push(...c.reasons);
        if (c.decision) { row.status = 'needs-decision'; row.decisionReason = c.decision; }
        else {
          row.chain = c.chain;
          row.mos = c.chain!.podSysAdjusted / row.sed;
          row.status = row.mos >= x.targetMos ? 'pass' : 'fail';
        }
      }
    }
    if (row.sed !== undefined) row.podNeeded = row.sed * x.targetMos;
    row.provisional = row.provisionalReasons.length > 0;
    rows.push(row);
  }
  return rows.sort((a, b) => (b.podNeeded ?? 0) - (a.podNeeded ?? 0));
}
