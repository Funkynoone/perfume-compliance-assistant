import {
  PART_A_SECTIONS, compositionCheck, durabilityRecorded, effectProblems, matrixSummary, microNeeds, microRecorded, otherInfoRecorded, packagingComplete, resolveSection, specComplete,
  specRowProblems, stabilityMatch, stabilityRecorded, unavoidabilityComplete, isUseRecorded,
  type PartASection, type SectionState,
} from '@pc/engine';
import type { Analysis, Project } from './analysis';
import { currentVersionRecord, hasUnsavedEdits } from './versionBasics';

export interface SectionInfo { id: PartASection; state: SectionState; detail: string; justification?: string }

export const SECTION_TITLE: Record<PartASection, string> = {
  A1: '1. Quantitative and qualitative composition', A2: '2. Physical/chemical characteristics and stability', A3: '3. Microbiological quality',
  A4: '4. Impurities, traces, packaging material', A5: '5. Normal and reasonably foreseeable use', A6: '6. Exposure to the cosmetic product', A7: '7. Exposure to the substances',
  A8: '8. Toxicological profile of the substances', A9: '9. Undesirable effects', A10: '10. Information on the cosmetic product',
};
export const STATE_LABEL: Record<SectionState, string> = { provided: 'PROVIDED', justified: 'NOT RELEVANT, JUSTIFIED', missing: 'MISSING' };

/** Prohibited presences (Annex II, IFRA prohibition) that the assessor justified: each needs evidence of technical unavoidability (Decision 3.4.2). */
export function justifiedPresences(a: Analysis): { key: string; label: string }[] {
  return [
    ...a.annex.filter((f) => f.annex === 'II' && f.status === 'justified').map((f) => ({ key: f.key, label: `Annex II entry ${f.ref}: ${f.names[0] ?? ''}` })),
    ...a.ifra.filter((r) => r.status === 'justified').map((r) => ({ key: r.id, label: `IFRA ${r.id.replace('IFRA_STD_', '')} ${r.title}` })),
  ];
}

/** The tested formula against the working copy. */
export function stabilityState(p: Project) {
  const v = currentVersionRecord(p);
  return stabilityMatch(p.product.stability, { number: v?.number, hash: v?.hash, unsavedEdits: hasUnsavedEdits(p) });
}

export function productProblems(p: Project): { composition: string[]; specs: string[] } {
  return {
    composition: compositionCheck(p.product.ingredients, p.concentrateShare).problems,
    specs: p.product.specs.flatMap(specRowProblems),
  };
}

/** Status of every Part A section from the records. 'Provided' means the records exist, never that they are adequate. */
export function partASections(p: Project, a: Analysis): SectionInfo[] {
  const pr = p.product;
  const out: Record<PartASection, { provided: boolean; detail: string }> = {} as never;
  const cc = compositionCheck(pr.ingredients, p.concentrateShare);
  const noFunc = a.formulaMaterials.filter((m) => !m.func?.trim()).length;

  out.A1 = a.lines.length === 0 ? { provided: false, detail: 'No formula entered.' }
    : { provided: cc.ok && pr.ethanolPercent !== undefined && noFunc === 0, detail: [...cc.problems, ...(pr.ethanolPercent === undefined ? ['Ethanol % w/w is not recorded.'] : []), ...(noFunc ? [`${noFunc} material(s) have no function.`] : [])].join(' ') || 'Composition of the finished product, ethanol content and the function of every material are recorded.' };

  const noSpec = a.formulaMaterials.filter((m) => !specComplete(m.spec)).length;
  const specProblems = pr.specs.flatMap(specRowProblems);
  const noResult = pr.specs.filter((r) => !r.result.trim()).length;
  const stab = stabilityRecorded(pr.stability);
  const dur = durabilityRecorded(pr.stability);
  out.A2 = {
    provided: pr.specs.length > 0 && specProblems.length === 0 && noResult === 0 && noSpec === 0 && stab && dur,
    detail: [
      noSpec ? `${noSpec} of ${a.formulaMaterials.length} raw material(s) have an incomplete specification.` : '',
      !pr.specs.length ? 'No finished product specification.' : specProblems.length ? `${specProblems.length} specification problem(s).` : noResult ? `${noResult} specification row(s) have no result.` : '',
      !stab ? 'The stability study record is incomplete.' : '',
      !dur ? 'The date of minimum durability or period after opening and its justification are not recorded.' : '',
    ].filter(Boolean).join(' ') || 'Raw material and finished product specifications, the stability study and the durability decision are recorded.',
  };

  const micro = microRecorded(pr.micro, pr.ethanolPercent);
  out.A3 = { provided: micro, detail: micro ? 'The microbiological category, its justification and any required results are recorded.' : 'No complete microbiological record: choose the category, give the justification and enter the results the category needs.' };

  const just = justifiedPresences(a);
  const noEvidence = just.filter((j) => !unavoidabilityComplete(pr.unavoidable[j.key])).length;
  const pack = pr.packaging.length > 0 && pr.packaging.every(packagingComplete);
  out.A4 = {
    provided: pack && noEvidence === 0,
    detail: [!pr.packaging.length ? 'No packaging component recorded.' : !pack ? 'A packaging component is incomplete.' : '', noEvidence ? `${noEvidence} justified prohibited presence(s) have no evidence of technical unavoidability or no ALARA statement.` : ''].filter(Boolean).join(' ') || 'Packaging components and the evidence for justified traces are recorded.',
  };

  out.A5 = { provided: isUseRecorded(pr.use), detail: isUseRecorded(pr.use) ? 'Intended use, foreseeable use, misuse with a linked warning and the exposure conditions are recorded.' : 'Intended use, foreseeable use, each misuse with its warning, or an exposure condition is not recorded.' };

  out.A6 = { provided: p.exposure.dailyAmountG !== undefined && a.exposureIssues.length === 0, detail: p.exposure.dailyAmountG === undefined ? 'No daily amount.' : a.exposureIssues.length ? `${a.exposureIssues.length} exposure input(s) incomplete.` : 'Dermal exposure inputs are set with sources. The inhalation route of a spray is not assessed.' };
  const withSed = a.mos.filter((r) => r.sed !== undefined).length;
  out.A7 = { provided: a.mos.length > 0 && withSed === a.mos.length, detail: `SED calculated for ${withSed} of ${a.mos.length} substances by the percentage method or equation (4). The inhalation route is not calculated.` };

  const ms = matrixSummary(a.mos.map((r) => r.cas), pr.matrix);
  out.A8 = { provided: a.mos.length > 0 && ms.missing === 0, detail: a.mos.length === 0 ? 'No substances to assess.' : `Toxicological profile matrix: ${ms.data} cell(s) with data, ${ms.notRelevant} not relevant with a justification, ${ms.ifra} addressed by an IFRA Standard (assessor's choice), ${ms.missing} missing.` };

  const effProblems = pr.effects.entries.flatMap((e) => effectProblems(e));
  out.A9 = { provided: (pr.effects.entries.length > 0 || !!pr.effects.noneReportedOn) && effProblems.length === 0, detail: effProblems.length ? `${effProblems.length} problem(s) in the log.` : pr.effects.entries.length || pr.effects.noneReportedOn ? `${pr.effects.entries.length} entr${pr.effects.entries.length === 1 ? 'y' : 'ies'} in the log${pr.effects.noneReportedOn ? `; none reported, stated on ${pr.effects.noneReportedOn}` : ''}.` : 'No log and no statement that none was reported.' };

  out.A10 = { provided: otherInfoRecorded(pr.other), detail: otherInfoRecorded(pr.other) ? 'The animal testing statement is recorded and dated.' : 'The animal testing statement (Article 11(2)(e)) is not recorded.' };

  return PART_A_SECTIONS.map((id) => {
    const r = resolveSection(id, out[id].provided, pr);
    return { id, state: r.state, detail: out[id].detail, justification: r.justification };
  });
}

/** The ethanol rule of the microbiology section, as plain facts. */
export const microFacts = (p: Project) => microNeeds(p.product.micro, p.product.ethanolPercent);
