import { libraryCompleteness } from '@pc/engine';
import type { Analysis, Packs, Project } from './analysis';
import { LABEL_ITEMS, LABEL_LINES, STANDARD_PRECAUTIONS } from './labelStrings';
import { partASections } from './productStatus';
import type { PartASection } from '@pc/engine';
import { decisionPoints, reviewSummary, stateOf } from './review';
import { STAGE_DATA, type StageData } from './stageData';

export { resolveRef, stageById, stageOfDecision, SOURCES, LINKS_CHECKED } from './stageData';

/**
 * A stage status only says whether a record exists. It never says that a stage is complete in the sense of the law, and never concludes anything.
 * 'justified' (not relevant, with a justification) has no data behind it until the records of Part A exist; it is part of the vocabulary now.
 */
export type StageStatus = 'done' | 'in-progress' | 'missing' | 'justified' | 'needs-assessor';
export interface StageState { status: StageStatus; detail: string }

export const STATUS_LABEL: Record<StageStatus, string> = {
  done: 'DONE', 'in-progress': 'IN PROGRESS', missing: 'MISSING', justified: 'JUSTIFIED AS NOT RELEVANT', 'needs-assessor': 'NEEDS ASSESSOR DECISION',
};
export const STATUS_TONE: Record<StageStatus, 'ok' | 'warn' | 'fail'> = { done: 'ok', 'in-progress': 'warn', missing: 'fail', justified: 'ok', 'needs-assessor': 'warn' };

type Ctx = { p: Project; a: Analysis; packs?: Packs };
const st = (status: StageStatus, detail: string): StageState => ({ status, detail });

/** The Dutch strings of the label resource that no person has confirmed. */
export function unconfirmedDutch(): { total: number; open: number } {
  const all = [...LABEL_ITEMS, ...LABEL_LINES, ...STANDARD_PRECAUTIONS];
  return { total: all.length, open: all.filter((s) => !s.confirmed).length };
}

const review = ({ p, a, packs }: Ctx) => {
  const dps = decisionPoints(a, p, packs);
  return { dps, sum: reviewSummary(dps, p.review), is: (id: string) => { const d = dps.find((x) => x.id === id); return !!d && stateOf(d, p.review[id]) === 'reviewed'; } };
};

/** A Part A section status from the records of tab 4b: provided is done, justified is justified, anything else is missing, or in progress when some of the records exist. */
const fromSection = (c: Ctx, id: PartASection, partial: boolean): StageState => {
  const x = partASections(c.p, c.a).find((y) => y.id === id)!;
  if (x.state === 'provided') return st('done', x.detail);
  if (x.state === 'justified') return st('justified', `Marked not relevant, with the justification: ${x.justification}`);
  return st(partial ? 'in-progress' : 'missing', x.detail);
};

const STATUS_FN: Record<string, (c: Ctx) => StageState> = {
  S0: ({ a }) => {
    if (a.lines.length === 0) return st('missing', 'No formula entered.');
    const c = libraryCompleteness(a.formulaMaterials);
    const verified = a.formulaMaterials.length - a.unverifiedMaterials.length - a.notChecked.length;
    const gaps = c.totalGaps;
    if (gaps === 0 && a.readiness.ready && a.readiness.excepted.length === 0) return st('done', `All ${c.materials} materials have a verified identity and every required supplier document.`);
    return st('in-progress', `${c.materials} materials; identity verified for ${Math.max(0, verified)}, ${a.unverifiedMaterials.length} unverified; ${c.withAllDocs} have all documents; ${gaps} open gaps.`);
  },
  A1: (c) => c.a.lines.length === 0 ? st('missing', 'No formula entered.') : fromSection(c, 'A1', true),
  A2: (c) => fromSection(c, 'A2', c.p.product.specs.length > 0 || c.p.product.stability.checkpoints.length > 0 || c.a.formulaMaterials.some((m) => !!m.spec)),
  A3: (c) => fromSection(c, 'A3', !!c.p.product.micro.category),
  A4: (c) => {
    const { a } = c;
    const open = a.ifra.filter((r) => r.status === 'present-prohibited').length + a.annex.filter((f) => f.annex === 'II' && f.status === 'fail').length;
    if (open > 0) return st('needs-assessor', `${open} prohibited substance(s) present without a recorded justification. ${partASections(c.p, c.a).find((x) => x.id === 'A4')!.detail}`);
    return fromSection(c, 'A4', c.p.product.packaging.length > 0);
  },
  A5: (c) => fromSection(c, 'A5', !!c.p.product.use.intended?.trim() || !!c.p.product.use.foreseeable?.trim()),
  A6: ({ p, a }) => {
    const set = p.exposure.dailyAmountG !== undefined;
    if (!set) return st('missing', 'No daily amount: no value is set and the guidance has no default for a fine fragrance.');
    return st('in-progress', a.exposureIssues.length ? `Daily amount set; ${a.exposureIssues.length} exposure input(s) incomplete.` : 'Dermal exposure inputs are set with sources. The inhalation parameters of a spray have no record.');
  },
  A7: ({ a }) => {
    const rows = a.mos.length;
    const withSed = a.mos.filter((r) => r.sed !== undefined).length;
    if (rows === 0 || withSed === 0) return st('missing', 'No SED calculated: the exposure inputs are incomplete.');
    return st('in-progress', `SED calculated for ${withSed} of ${rows} substances by the percentage method. The inhalation route is not calculated.`);
  },
  A8: (c) => {
    const { a } = c;
    const rows = a.mos;
    if (rows.length === 0) return st('missing', 'No substances to assess.');
    const withEntry = rows.filter((r) => r.pod || r.ttc).length;
    if (withEntry === 0) return st('missing', `No point of departure or TTC entry for any of ${rows.length} substances.`);
    const decide = rows.filter((r) => r.status === 'needs-decision').length;
    if (decide > 0) return st('needs-assessor', `${decide} of ${rows.length} substances have a dermal or inhalation study and no margin of safety: the assessor must enter the internal dose (PoDsys) or decide. Only the systemic margin of safety is recorded; other endpoints have no record.`);
    const unconf = rows.filter((r) => (r.pod && !r.pod.assessorConfirmed) || (!r.pod && r.ttc && !r.ttc.assessorConfirmed)).length;
    if (unconf > 0) return st('needs-assessor', `${withEntry} of ${rows.length} substances have an entry; ${unconf} are not confirmed by the assessor. ${partASections(c.p, c.a).find((x) => x.id === 'A8')!.detail}`);
    return fromSection(c, 'A8', true);
  },
  A9: (c) => fromSection(c, 'A9', false),
  A10: (c) => fromSection(c, 'A10', !!c.p.product.other.animalTesting || !!c.p.product.other.supplierAssessments?.trim()),
  B1: (c) => (review(c).is('judgement:conclusion')
    ? st('done', 'The assessor has ticked the conclusion decision point. The conclusion is written in the document, never by the app.')
    : st('needs-assessor', 'Written by the assessor only; the decision point is not ticked.')),
  B2: (c) => (review(c).is('judgement:label')
    ? st('done', 'The assessor has ticked the warnings decision point.')
    : st('needs-assessor', 'Suggested warnings are in Part B section 2; the assessor has not ticked the decision point.')),
  B3: (c) => {
    const { sum } = review(c);
    if (sum.reviewed === sum.total && sum.total > 0) return st('done', `All ${sum.total} decision points are ticked by the assessor.`);
    if (sum.reviewed > 0) return st('in-progress', `${sum.reviewed} of ${sum.total} decision points ticked; ${sum.open} open, ${sum.changed} changed since the tick.`);
    return st('needs-assessor', `None of the ${sum.total} decision points is ticked.`);
  },
  B4: ({ p }) => {
    if (p.snapshot) return st('in-progress', `Review frozen on ${p.snapshot.date} by ${p.snapshot.assessor}. Qualification, address and signature are filled in by hand in the document.`);
    if (p.assessorName.trim()) return st('in-progress', `Assessor name entered (${p.assessorName.trim()}); the review is not frozen.`);
    return st('needs-assessor', 'No assessor name entered; credentials are filled in by hand in the document.');
  },
  P: () => st('missing', 'No record in the app: the manufacturing description and the GMP statement are templates. The animal testing statement is recorded in tab 4b (Part A section 10).'),
  L: ({ a }) => {
    if (a.lines.length === 0) return st('missing', 'No formula entered.');
    const d = unconfirmedDutch();
    if (d.open > 0) return st('needs-assessor', `${d.open} of ${d.total} Dutch label strings are not confirmed by a native speaker. ${a.allergens.filter((r) => r.declare).length} allergens to declare${a.allergensAreMinimums ? ' (a minimum: the check is incomplete)' : ''}.`);
    return st('in-progress', 'All Dutch strings are confirmed; the label items (batch format, sizes) have no record.');
  },
  C: () => st('missing', 'No record in the app: the data sheet is a draft to copy into the portal; nothing is submitted.'),
  M: ({ p }) => {
    if (p.versions.length > 0 && p.snapshot) return st('in-progress', `${p.versions.length} formula version(s) saved and a review frozen. Undesirable effects are logged in tab 4b; the app compares only the counts per year.`);
    if (p.versions.length > 0) return st('in-progress', `${p.versions.length} formula version(s) saved; no review frozen.`);
    return st('missing', 'No formula version saved and no review frozen.');
  },
};

export interface Stage extends StageData { status: (p: Project, a: Analysis, packs?: Packs) => StageState }

/** Every stage with its status function, in order. */
export const STAGES: Stage[] = STAGE_DATA.map((d) => ({ ...d, status: (p, a, packs) => (STATUS_FN[d.id] ?? (() => st('missing', 'No status rule.')))({ p, a, packs }) }));

export interface StageSummary { total: number; withRecord: number; needAssessor: number; missing: number }

/** "N of 19 stages have a record, M need the assessor": a record is any status other than missing and needs-assessor. */
export function stageSummary(p: Project, a: Analysis, packs?: Packs): { summary: StageSummary; states: Record<string, StageState> } {
  const states: Record<string, StageState> = {};
  for (const s of STAGES) states[s.id] = s.status(p, a, packs);
  const v = Object.values(states);
  return {
    states,
    summary: {
      total: v.length,
      withRecord: v.filter((x) => x.status === 'done' || x.status === 'in-progress' || x.status === 'justified').length,
      needAssessor: v.filter((x) => x.status === 'needs-assessor').length,
      missing: v.filter((x) => x.status === 'missing').length,
    },
  };
}

export const summaryLine = (s: StageSummary): string => `${s.withRecord} of ${s.total} stages have a record, ${s.needAssessor} need the assessor, ${s.missing} are missing.`;
