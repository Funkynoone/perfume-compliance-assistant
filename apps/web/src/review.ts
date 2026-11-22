import { DEFAULT_COVERAGE_THRESHOLD, ENDPOINTS, effectsByYear, cellOf, compositionStatus, effectiveState, identityVerified, materialStatus, packagingComplete } from '@pc/engine';
import { SECTION_TITLE, justifiedPresences, microFacts, partASections, stabilityState } from './productStatus';
import { DURABILITY_LABEL, MICRO_CATEGORY_LABEL, STABILITY_MATCH_TEXT } from './productStrings';
import type { Analysis, Packs, Project, ReviewEntry } from './analysis';
import { DRAFT_HEADER, front, footerText, pct, slug, type Block, type DocModel } from './report';
import { versionLabel } from './versionBasics';

export type Category = 'Identity' | 'Constituents' | 'Limits' | 'Exposure' | 'Points of departure' | 'Scope of checks' | 'Judgement';

export interface DecisionPoint {
  id: string; // stable across edits so ticks survive unrelated changes
  category: Category;
  title: string;
  /** what the software assumed or computed; any change to this text invalidates an earlier tick */
  detail: string;
}

export type ReviewState = 'open' | 'reviewed' | 'changed';

/** FNV-1a, enough to detect that the text a tick refers to has changed. */
export function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function decisionPoints(a: Analysis, p: Project, _packs?: Packs): DecisionPoint[] {
  const out: DecisionPoint[] = [];
  const add = (id: string, category: Category, title: string, detail: string) => out.push({ id, category, title, detail });

  for (const m of p.materials.filter((x) => a.lines.some((l) => [x.name, ...x.aliases].includes(l.name)))) {
    if (m.type === 'single' && m.cas) add(`identity:${m.id}`, 'Identity', `${m.name}: identity and purity`, `Treated as 100 % pure ${m.cas}, ${identityVerified(m) ? `VERIFIED from ${m.verification!.document}, dated ${m.verification!.date}` : 'UNVERIFIED: not read from a supplier document'}. Purity ${m.purity !== undefined ? pct(m.purity, 1) + ' is stored but not applied' : 'not stated'}. Supplier: ${m.supplier ?? 'not set'}. Documents missing: ${materialStatus(m).missingDocs.length}.`);
    else if (m.type !== 'single') {
      const total = m.constituents.reduce((x, c) => x + c.fraction, 0);
      add(`constituents:${m.id}`, 'Constituents', `${m.name}: composition of a ${m.type} material`, m.constituents.length
        ? `${m.constituents.length} constituents summing to ${pct(total, 2)}; sources: ${[...new Set(m.constituents.map((c) => c.source))].join(', ')}${m.typicalLevelsFrom ? ` (IFRA typical levels of "${m.typicalLevelsFrom}", Annex on contributions from other sources: not supplier analysis)` : ''}. The remaining ${pct(Math.max(0, 1 - total), 2)} is unknown and not checked. Composition: ${(() => { const c = compositionStatus(m, p.coverageThreshold ?? DEFAULT_COVERAGE_THRESHOLD); return `${c.state.toUpperCase()}, listed constituents cover ${pct(c.coverage.typical, 1)} (typical) and ${pct(c.coverage.max, 1)} (maximum) of the weight; limits use the maximum`; })()}. Identity: ${identityVerified(m) ? `VERIFIED from ${m.verification!.document}, dated ${m.verification!.date}` : 'UNVERIFIED (no supplier document captured)'}.`
        : 'No constituent data. Its contribution to restricted substances and allergens is NOT included in any result.');
    }
  }
  for (const x of a.readiness.excepted) add(`exception:${x.id}`, 'Identity', `${x.name}: unverified identity accepted by exception`, `Exception recorded ${x.date}: ${x.reason}`);
  for (const name of a.notChecked) add(`unchecked:${name}`, 'Scope of checks', `${name}: not checked`, 'No library entry or no CAS. Excluded from every check. Decide how to close the gap (supplier data, replace, accept with justification).');

  for (const f of a.annex.filter((x) => x.status === 'fail' || x.status === 'needs-decision' || x.status === 'not-expected-check' || x.status === 'justified'))
    add(`annex:${f.key}`, 'Limits', `EU Annex ${f.annex} entry ${f.ref}: ${f.names[0] ?? ''}`, `${pct(f.level)} in product, status ${f.status}${f.cap !== undefined ? `, cap ${pct(f.cap)}` : ''}. ${f.reason}${f.justification ? ` Justification: ${f.justification}` : ''}`);
  for (const r of a.ifra.filter((x) => x.status === 'fail' || x.status === 'present-prohibited' || x.status === 'needs-review'))
    add(`ifra:${r.id}`, 'Limits', `IFRA ${r.id.replace('IFRA_STD_', '')} ${r.title}`, `${pct(r.level)} in product, status ${r.status}${r.limit !== undefined ? `, limit ${pct(r.limit)}` : ''}.`);
  for (const r of a.ifra.filter((x) => x.specificationChecklist))
    add(`spec:${r.id}`, 'Limits', `Specification ${r.id.replace('IFRA_STD_', '')} ${r.title}`, 'Supplier certificate must confirm the purity specification.');
  add('limits:group-cap', 'Limits', 'Group caps are summed', 'Rose ketones (Annex III entry 157) and IFRA group standards are applied as a sum over all member CAS. Confirm this reading.');
  add('limits:rounding', 'Limits', 'No rounding before comparing with a limit', 'The IFRA Guidance gives no rounding rule for compliance checks; exact values are compared.');

  const x = p.exposure;
  add('exposure:daily', 'Exposure', 'Daily amount applied', `${x.dailyAmountG ?? 'NOT SET'} g/day. Source: ${x.sources.dailyAmountG || 'none'}.`);
  add('exposure:other', 'Exposure', 'Retention, dermal absorption, body weight, target MoS', `Retention ${x.retention} (${x.sources.retention}); absorption ${pct(x.absorption, 0)} (${x.sources.absorption}); body weight ${x.bodyWeightKg} kg (${x.sources.bodyWeightKg}); target MoS ${x.targetMos} (${x.sources.targetMos}).`);
  for (const r of a.mos) {
    if (r.pod) {
      add(`pod:${r.cas}`, 'Points of departure', `PoD for ${r.materials.join(' + ')} (${r.cas})`, `${r.pod.podType} ${r.pod.value} mg/kg bw/day, ${r.route ?? 'oral'} route${r.routeConfirmed === false ? ' (route not confirmed)' : ''}, ${r.pod.sourceDocument}${r.pod.page ? `, p.${r.pod.page}` : ''}. ${r.chain ? `Steps: ${r.chain.text}. ` : ''}MoS ${r.mos?.toPrecision(4) ?? 'not calculated'}${r.provisional ? ` (provisional: ${r.provisionalReasons.join('; ')})` : ''}.`);
      if (r.status === 'needs-decision') add(`podsys:${r.cas}`, 'Points of departure', `Internal dose (PoDsys) for ${r.materials.join(' + ')} (${r.cas}): assessor decision`, `${r.decisionReason ?? ''} No margin of safety is calculated until the assessor enters the internal dose with a source and a justification, or decides otherwise.`);
      else if (r.pod.podSysOverride) add(`podsys:${r.cas}`, 'Points of departure', `Internal dose (PoDsys) entered for ${r.materials.join(' + ')} (${r.cas})`, `PoDsys ${r.pod.podSysOverride.value} mg/kg bw/day. Source: ${r.pod.podSysOverride.source}. Justification: ${r.pod.podSysOverride.justification}. ${r.pod.podSysOverride.assessorConfirmed ? 'Confirmed by the assessor.' : 'Not yet confirmed by the assessor: the margin of safety stays provisional.'}`);
    }
    else add(`pod:${r.cas}`, 'Points of departure', `No PoD for ${r.materials.join(' + ')} (${r.cas})`, `Level ${pct(r.level)}; PoD needed for target MoS ${r.podNeeded?.toPrecision(3) ?? 'not calculated'} mg/kg bw/day. Enter a PoD or justify exclusion.`);
  }
  add('scope:annex', 'Scope of checks', 'EU Annexes II to VI check', `${a.annexInfo.text}. Natural substances without constituents and materials without CAS cannot be checked (${a.annexInfo.cannotCheck.length}). Group entries are summed; scope rules are read from the printed product type text and need assessor confirmation where marked. CLP Annex VI (CMR) is not checked.`);
  const pr = p.product;
  const mn = microFacts(p);
  add('judgement:micro', 'Judgement', 'Microbiological quality rationale', pr.micro.category
    ? `Category: ${MICRO_CATEGORY_LABEL[pr.micro.category]}. Ethanol ${pr.ethanolPercent ?? 'NOT RECORDED'} % w/w. Justification: ${pr.micro.justification?.trim() || 'NOT WRITTEN'}. Raw materials: ${pr.micro.rawMaterialNote?.trim() || 'no note'}. ${mn.challengeTest ? `Challenge test: ${pr.micro.challengeTest?.trim() || 'NOT RECORDED'}. ` : ''}${mn.finishedProductTests ? `Finished-product results: ${pr.micro.finishedProductResults.filter((r) => r.result.trim()).length} recorded. ` : ''}${mn.categoryMismatch ? `${mn.categoryMismatch} ` : ''}The software does not judge the rationale.`
    : 'No category chosen and no data in the software. State the rationale (high-ethanol product) in tab 4b.');
  const sm = stabilityState(p);
  const st = pr.stability;
  add('judgement:stability', 'Judgement', 'Stability and packaging compatibility', st.conditions || st.checkpoints.length || pr.packaging.length
    ? `Stability: conditions ${st.conditions?.trim() || 'not recorded'}; duration ${st.duration?.trim() || 'not recorded'}; containers ${st.containers?.trim() || 'not recorded'}; ${st.checkpoints.filter((c) => c.result.trim()).length} checkpoint result(s); tested formula version ${st.formulaVersion ?? 'not linked'}${STABILITY_MATCH_TEXT[sm] ? ` (${STABILITY_MATCH_TEXT[sm]})` : ''}. Durability: ${st.durability.choice ? `${DURABILITY_LABEL[st.durability.choice]}, ${st.durability.value?.trim() || 'no value'}; justification ${st.durability.justification?.trim() || 'NOT WRITTEN'}` : 'not decided'}. Packaging: ${pr.packaging.length} component(s) recorded, ${pr.packaging.filter(packagingComplete).length} complete.`
    : 'No data in the software. Define conditions and duration; record results in tab 4b (Part A sections 2 and 4).');
  for (const j of justifiedPresences(a)) {
    const u = pr.unavoidable[j.key];
    add(`unavoidable:${j.key}`, 'Judgement', `Trace of a prohibited substance, justified: ${j.label}`, `Evidence of technical unavoidability: ${u?.evidence.trim() || 'NOT RECORDED'}. ALARA statement: ${u?.alara.trim() || 'NOT RECORDED'}. The assessor decides whether the level is toxicologically acceptable (Decision 3.4.2).`);
  }
  for (const r of a.mos) {
    const cells = ENDPOINTS.map((e) => ({ e, c: cellOf(pr.matrix, r.cas, e.id) })).filter((x) => effectiveState(x.c) === 'not-relevant' || effectiveState(x.c) === 'ifra');
    if (cells.length) add(`matrix:${r.cas}`, 'Points of departure', `Toxicological profile of ${r.materials.join(' + ')} (${r.cas}): endpoints not relevant or addressed by an IFRA Standard`, cells.map(({ e, c }) => (c.state === 'ifra' ? `${e.label}: addressed by IFRA Standard ${c.ifraStandard}, certificate ${c.certificateLink}` : `${e.label}: not relevant, ${c.justification}`)).join('; ') + '. Repeat and validate in Part B (Decision 3, 3.8.2).');
  }
  for (const sec of partASections(p, a).filter((x) => x.state === 'justified'))
    add(`justify:${sec.id}`, 'Judgement', `Part A section ${SECTION_TITLE[sec.id]} marked not relevant`, `Justification entered by the owner: ${sec.justification}. The assessor repeats and validates it in Part B (Decision 2013/674/EU, section 3).`);
  add('reassess:triggers', 'Judgement', 'Re-assessment triggers (Decision 4.3.2)', `Changes to the law, to the toxicology, to the formula or to a specification are followed by the input hash (${versionLabel(p)}). Changed conditions of use and a rising trend of undesirable effects are for the assessor: ${pr.effects.entries.length} entr${pr.effects.entries.length === 1 ? 'y' : 'ies'} in the log${pr.effects.entries.length ? `, ${effectsByYear(pr.effects.entries).map((y) => `${y.year}: ${y.total}`).join('; ')}` : ''}.`);
  add('judgement:label', 'Judgement', 'Warnings and label language', 'Suggested warnings are in Part B section 2. Dutch is probably required for precautions and function; confirm.');
  add('judgement:conclusion', 'Judgement', 'Assessment conclusion (Part B section 1)', 'Written by the assessor only.');
  return out;
}

export function stateOf(dp: DecisionPoint, e: ReviewEntry | undefined): ReviewState {
  if (!e?.reviewed) return 'open';
  return e.fingerprint === fingerprint(dp.detail) ? 'reviewed' : 'changed';
}

export function reviewSummary(dps: DecisionPoint[], review: Project['review']) {
  const s = dps.map((d) => stateOf(d, review[d.id]));
  return { total: dps.length, reviewed: s.filter((x) => x === 'reviewed').length, open: s.filter((x) => x === 'open').length, changed: s.filter((x) => x === 'changed').length };
}

/** The reports are outdated when the inputs differ from the ones the assessor froze. */
export function isOutdated(p: Project, currentHash: string): boolean {
  return !!p.snapshot && p.snapshot.hash !== currentHash;
}

export function docSignoff(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  const dps = decisionPoints(a, p, packs);
  const sum = reviewSummary(dps, p.review);
  const label = { open: 'OPEN', reviewed: 'REVIEWED', changed: 'CHANGED SINCE REVIEW' } as const;
  const blocks: Block[] = [
    { t: 'h1', text: `Assessor review record: ${p.name}` },
    { t: 'p', tone: 'muted', text: 'Confirmations below were made by the assessor in the software. The software never ticks them. This record is not a signature and not a conclusion.' },
    ...front(a, p, packs, hash, generated, `Assessor review record, ${p.name}`),
    { t: 'p', text: `${versionLabel(p)}: this review belongs to that version. A new formula version starts without a frozen snapshot and keeps only the ticks whose text did not change.` },
    { t: 'p', text: `Assessor: ${p.assessorName || '[not entered]'}. Decision points: ${sum.total}; reviewed ${sum.reviewed}, open ${sum.open}, changed since review ${sum.changed}.` },
    ...(p.snapshot ? [{ t: 'p', tone: p.snapshot.hash === hash ? 'muted' : 'fail', text: p.snapshot.hash === hash ? `Review frozen on ${p.snapshot.date} against input hash ${p.snapshot.hash.slice(0, 16)}: inputs unchanged.` : `OUTDATED: review was frozen on ${p.snapshot.date} against input hash ${p.snapshot.hash.slice(0, 16)}, but the inputs now hash to ${hash.slice(0, 16)}. Reassess.` } as Block] : [{ t: 'p', tone: 'warn', text: 'No frozen review snapshot.' } as Block]),
    { t: 'table', head: ['Category', 'Decision point', 'What the software assumed', 'State', 'Date', 'Assessor note'], rows: dps.map((d) => {
      const e = p.review[d.id];
      return [d.category, d.title, d.detail, label[stateOf(d, e)], e?.reviewedOn ?? '', e?.note ?? ''];
    }) },
    { t: 'fill', label: 'Name, qualification, date and signature of the safety assessor' },
  ];
  return { id: 'review-record', title: `Assessor review record: ${p.name}`, fileBase: `${slug(p.name)}-review-record-DRAFT`, header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p), blocks };
}
