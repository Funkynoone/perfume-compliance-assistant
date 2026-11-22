import {
  CONDITION_KEYS, ENDPOINTS, MICRO_LIMITS, MISUSE_KEYS, cellOf, compositionCheck, effectiveState, effectsByYear, effectsSince, microNeeds, packagingComplete, specComplete,
  type PartASection,
} from '@pc/engine';
import type { Analysis, Project } from './analysis';
import type { Block } from './report';
import { SECTION_TITLE, STATE_LABEL, justifiedPresences, partASections, stabilityState, type SectionInfo } from './productStatus';
import {
  CAUSALITY_LABEL, CELL_CODE, CELL_STATE_LABEL, DURABILITY_LABEL, GMP_REFERENCE, MICRO_CATEGORY_LABEL, MICRO_SOURCE, MISUSE_LABEL, SECTION_BANNER, STABILITY_MATCH_TEXT, warningLabel,
} from './productStrings';

const txt = (s: string | undefined, none = 'NOT RECORDED') => (s && s.trim() ? s.trim() : none);

/** One line under a Part A heading: the state of the section from the records, with the justification when it is marked not relevant. */
export function sectionStatusBlock(info: SectionInfo): Block[] {
  const tone = info.state === 'provided' ? 'muted' : info.state === 'justified' ? 'warn' : 'fail';
  return [
    { t: 'p', tone, text: `Section status: ${STATE_LABEL[info.state]}. ${info.state === 'justified' ? `Justification (the assessor repeats and validates it in Part B): ${info.justification}` : info.detail}` },
    ...(info.state === 'provided' ? [{ t: 'p', tone: 'muted', text: SECTION_BANNER } as Block] : []),
  ];
}

export function section1(a: Analysis, p: Project): Block[] {
  const pr = p.product;
  const cc = compositionCheck(pr.ingredients, p.concentrateShare);
  return [
    { t: 'h3', text: 'Other ingredients of the finished product (Decision 3.1)' },
    pr.ingredients.length
      ? { t: 'table', head: ['Ingredient', 'Kind', 'Function', '% w/w', 'Supplier', 'Note'], rows: pr.ingredients.map((i) => [i.name, i.kind, txt(i.func), i.percent === undefined ? 'NOT RECORDED' : String(i.percent), i.supplier ?? '', i.note ?? '']) }
      : { t: 'fill', label: 'Other ingredients of the finished product (denatured ethanol and its denaturant, water, antioxidant, colour, UV filter) with function and percentage' },
    { t: 'p', tone: cc.ok ? 'muted' : 'warn', text: cc.total !== undefined ? `Concentrate ${cc.concentratePercent.toFixed(2)} % + other ingredients ${cc.othersPercent!.toFixed(2)} % = ${cc.total.toFixed(2)} % w/w.` : 'The total cannot be checked until every ingredient has a percentage.' },
    ...cc.problems.map((m): Block => ({ t: 'p', tone: 'warn', text: m })),
    { t: 'p', text: `Ethanol content of the finished product: ${pr.ethanolPercent === undefined ? 'NOT RECORDED' : `${pr.ethanolPercent} % w/w`}${pr.ethanolSource ? ` (${pr.ethanolSource})` : ''}. It is also used in the CPNP data sheet.` },
    { t: 'h3', text: 'Function of each raw material' },
    { t: 'table', head: ['Material', 'Function'], rows: a.formulaMaterials.map((m) => [m.name, txt(m.func)]) },
  ];
}

export function section2(a: Analysis, p: Project): Block[] {
  const pr = p.product;
  const st = pr.stability;
  const sm = stabilityState(p);
  return [
    { t: 'h3', text: 'Raw material specifications (Decision 3.2.1, 3.4.1)' },
    { t: 'table', head: ['Material', 'Purity', 'Main impurities', 'Reference method', 'Certificate', 'Complete'], rows: a.formulaMaterials.map((m) => [m.name, txt(m.spec?.purityText), txt(m.spec?.impurities), txt(m.spec?.method), txt(m.spec?.certificate), specComplete(m.spec) ? 'yes' : 'NO']) },
    { t: 'h3', text: 'Finished product specification (Decision 3.2.2)' },
    pr.specs.length
      ? { t: 'table', head: ['Parameter', 'Limit', 'Reference method', 'Result', 'Date'], rows: pr.specs.map((r) => [r.parameter, txt(r.limit), txt(r.method), txt(r.result), r.date]) }
      : { t: 'fill', label: 'Appearance, colour, odour, density, clarity, flash point, ethanol content, each with limit and method' },
    { t: 'h3', text: 'Stability study (Decision 3.2.3)' },
    { t: 'table', head: ['Item', 'Record'], rows: [
      ['Conditions', txt(st.conditions)], ['Duration', txt(st.duration)], ['Start date', txt(st.startDate)], ['Containers (inert and final pack)', txt(st.containers)],
      ['Formula version tested', st.formulaVersion === undefined ? 'NOT LINKED' : `version ${st.formulaVersion}, hash ${st.formulaHash?.slice(0, 12)}`],
      ['Preservative efficacy study', txt(st.preservativeEfficacy, 'none recorded')],
    ] },
    ...(STABILITY_MATCH_TEXT[sm] ? [{ t: 'p', tone: 'fail', text: STABILITY_MATCH_TEXT[sm]! } as Block] : []),
    st.checkpoints.length ? { t: 'table', head: ['Checkpoint', 'Date', 'Result'], rows: st.checkpoints.map((c) => [c.label, c.date, txt(c.result)]) } : { t: 'fill', label: 'Stability checkpoints and results' },
    { t: 'p', text: `Durability (Article 19(1)(c)): ${st.durability.choice ? `${DURABILITY_LABEL[st.durability.choice]}: ${txt(st.durability.value)}. Justification: ${txt(st.durability.justification, 'NOT WRITTEN')}` : 'NOT DECIDED'}.` },
  ];
}

export function section3(p: Project): Block[] {
  const m = p.product.micro;
  const n = microNeeds(m, p.product.ethanolPercent);
  return [
    { t: 'p', text: `Category (${MICRO_SOURCE}): ${m.category ? MICRO_CATEGORY_LABEL[m.category] : 'NOT CHOSEN'}. Ethanol: ${p.product.ethanolPercent === undefined ? 'NOT RECORDED' : `${p.product.ethanolPercent} % w/w`}.` },
    ...(n.categoryMismatch ? [{ t: 'p', tone: 'warn', text: n.categoryMismatch } as Block] : []),
    { t: 'p', text: `Scientific justification (the assessor validates it in Part B): ${txt(m.justification, 'NOT WRITTEN')}` },
    { t: 'p', text: `Microbiological quality of the raw materials (Decision 3.3.1): ${txt(m.rawMaterialNote, 'no note')}` },
    ...(n.challengeTest || n.finishedProductTests || m.category === 'other' || m.category === 'single-use'
      ? [
        ...(n.challengeTest ? [{ t: 'p', text: `Preservation challenge test: ${txt(m.challengeTest)}` } as Block] : []),
        { t: 'table', head: ['Microorganism', 'Limit, products for children under 3, eye area, mucous membranes', 'Limit, other products', 'Result', 'Date'], rows: MICRO_LIMITS.map((l) => { const r = m.finishedProductResults.find((x) => x.organism === l.organism); return [l.organism, l.sensitive, l.other, r?.result.trim() || 'NOT RECORDED', r?.date ?? '']; }) } as Block,
        { t: 'p', tone: 'muted', text: 'Limits as printed in the SCCS Notes of Guidance 12th revision, Table A.9, p.149 (EN ISO 17516:2014). A fine fragrance is normally "other products".' } as Block,
      ]
      : []),
    { t: 'p', tone: 'muted', text: GMP_REFERENCE },
  ];
}

export function section4(a: Analysis, p: Project): Block[] {
  const pr = p.product;
  const just = justifiedPresences(a);
  return [
    { t: 'h3', text: 'Impurities per material (Decision 3.4.1)' },
    { t: 'table', head: ['Material', 'Purity', 'Main impurities'], rows: a.formulaMaterials.map((m) => [m.name, txt(m.spec?.purityText), txt(m.spec?.impurities)]) },
    { t: 'h3', text: 'Traces of prohibited substances (Decision 3.4.2)' },
    just.length
      ? { t: 'table', head: ['Justified presence', 'Evidence of technical unavoidability', 'ALARA statement'], rows: just.map((j) => { const u = pr.unavoidable[j.key]; return [j.label, txt(u?.evidence), txt(u?.alara)]; }) }
      : { t: 'p', text: 'No prohibited presence has been justified by the assessor.' },
    { t: 'h3', text: 'Packaging material in contact with the product (Decision 3.4.3)' },
    pr.packaging.length
      ? { t: 'table', head: ['Component', 'Material', 'Supplier', 'Declaration', 'Migration or interaction evidence', 'Light protection', 'Complete'], rows: pr.packaging.map((c) => [c.component, txt(c.material), txt(c.supplier), c.fileName ? `${c.fileName} (kept outside this file)` : txt(c.declarationNote), txt(c.migration), c.lightProtection || 'NOT RECORDED', packagingComplete(c) ? 'yes' : 'NO']) }
      : { t: 'fill', label: 'Glass bottle, spray pump, cap and gasket: materials and supplier statements' },
  ];
}

export function section5(p: Project): Block[] {
  const u = p.product.use;
  return [
    { t: 'p', text: 'Product type: fine fragrance, leave-on, applied to skin by spray. IFRA Category 4.' },
    { t: 'table', head: ['Item', 'Record'], rows: [['Intended use', txt(u.intended)], ['Reasonably foreseeable use', txt(u.foreseeable)]] },
    { t: 'table', head: ['Misuse', 'Description', 'Linked warning in Part B'], rows: MISUSE_KEYS.map((k) => [MISUSE_LABEL[k], txt(u.misuse[k].description), warningLabel(u.misuse[k].warning)]) },
    { t: 'p', text: `Packaging artwork or photograph: ${u.artworkName ? `${u.artworkName} (kept outside this file; documents refer to it by name)` : 'none attached'}${u.artworkNote ? `. ${u.artworkNote}` : ''}` },
  ];
}

export function conditionsTable(p: Project): Block {
  const c = p.product.use.conditions;
  const label: Record<(typeof CONDITION_KEYS)[number], string> = { productType: 'Product type', area: 'Area of application', amountPerApplication: 'Amount per application', durationFrequency: 'Duration and frequency', routes: 'Foreseeable routes of exposure', targetGroup: 'Target group', particleSize: 'Impact of particle size on exposure' };
  return { t: 'table', head: ['Condition of use (Decision 3.6)', 'Record'], rows: CONDITION_KEYS.map((k) => [label[k], txt(c[k])]) };
}

export function section8(a: Analysis, p: Project): Block[] {
  const m = p.product.matrix;
  if (!a.mos.length) return [{ t: 'p', text: 'No identified substances.' }];
  const grid: Block = {
    t: 'table',
    head: ['Substance (CAS)', ...ENDPOINTS.map((e, i) => `(${i + 1})`)],
    rows: a.mos.map((r) => [`${r.materials.join(' + ')} (${r.cas})`, ...ENDPOINTS.map((e) => CELL_CODE[effectiveState(cellOf(m, r.cas, e.id))])]),
  };
  const details: string[][] = [];
  for (const r of a.mos) for (const [i, e] of ENDPOINTS.entries()) {
    const c = cellOf(m, r.cas, e.id);
    const s = effectiveState(c);
    if (s === 'missing') continue;
    details.push([`${r.materials.join(' + ')} (${r.cas})`, `(${i + 1}) ${e.label}`, CELL_STATE_LABEL[s], s === 'data' ? txt(c.source) : s === 'not-relevant' ? txt(c.justification) : `${c.ifraStandard}; certificate ${c.certificateLink}`]);
  }
  return [
    { t: 'p', text: 'Endpoints as printed in Decision 2013/674/EU section 3.8.2. Codes: D = data with its source, N = not relevant with a justification, I = addressed by an IFRA Standard (chosen by the assessor, with the certificate), - = missing. The software ships no toxicity data; entries are typed by the owner or the assessor.' },
    { t: 'list', numbered: true, items: ENDPOINTS.map((e) => e.label) },
    grid,
    ...(details.length ? [{ t: 'table', head: ['Substance', 'Endpoint', 'State', 'Source, justification or standard'], rows: details } as Block] : []),
  ];
}

export function section9(p: Project): Block[] {
  const e = p.product.effects;
  const years = effectsByYear(e.entries);
  const since = effectsSince(e.entries, p.snapshot?.date);
  return [
    { t: 'p', text: `First sale: ${txt(e.firstSaleDate, 'NOT RECORDED')}. ${e.noneReportedOn ? `The owner stated on ${e.noneReportedOn} that no undesirable effect has been reported.` : ''}` },
    ...(since.length ? [{ t: 'p', tone: 'fail', text: `NEW UNDESIRABLE EFFECT SINCE THE REVIEW: ${since.length} entr${since.length === 1 ? 'y was' : 'ies were'} added after the review was frozen on ${p.snapshot!.date}. The assessor may need to revise the assessment (Decision 3.9).` } as Block] : []),
    years.length ? { t: 'table', head: ['Year', 'Undesirable effects', 'of which serious'], rows: years.map((y) => [y.year, String(y.total), String(y.serious)]) } : { t: 'p', text: 'No entry in the log.' },
    ...(e.entries.length ? [{ t: 'table', head: ['Date', 'Description', 'Batch', 'Causality', 'Serious', 'Notified to the authority'], rows: e.entries.map((x) => [x.date, x.description, x.batch ?? '', CAUSALITY_LABEL[x.causality], x.serious ? 'yes' : 'no', x.serious ? `${x.notifiedOn ?? 'NOT NOTIFIED'}${x.notifiedFileName ? `, form ${x.notifiedFileName} (kept outside this file)` : ''}` : '']) } as Block] : []),
  ];
}

export function section10(p: Project): Block[] {
  const o = p.product.other;
  return [
    { t: 'p', text: `Animal testing (Article 11(2)(e)): ${o.animalTesting === 'none-known' ? 'none known, from supplier declarations' : o.animalTesting === 'performed' ? `performed: ${txt(o.animalDetails)}` : 'NOT RECORDED'}${o.animalConfirmedOn ? `. Confirmed by the owner on ${o.animalConfirmedOn}.` : ''}` },
    { t: 'p', text: `Supplier safety assessments of fragrance compounds used: ${txt(o.supplierAssessments, 'none recorded')}` },
    { t: 'p', text: `Other relevant information: ${txt(o.other, 'none')}` },
  ];
}

/** Part B 3.5: what Part A marked as not relevant, repeated for the assessor to validate. */
export function carriedJustifications(a: Analysis, p: Project): Block[] {
  const all = partASections(p, a);
  const just = all.filter((x) => x.state === 'justified');
  const missing = all.filter((x) => x.state === 'missing');
  return [
    ...(just.length
      ? [{ t: 'table', head: ['Part A section', 'Justification entered in Part A', 'Assessor validates'], rows: just.map((x) => [SECTION_TITLE[x.id as PartASection], x.justification ?? '', '[ ] validated  [ ] not accepted']) } as Block]
      : [{ t: 'p', text: 'No Part A section has been marked not relevant.' } as Block]),
    ...(missing.length ? [{ t: 'p', tone: 'warn', text: `Part A sections still missing: ${missing.map((x) => SECTION_TITLE[x.id]).join('; ')}. A missing item needs a justification in Part A that the assessor repeats here (Decision 2013/674/EU, section 3).` } as Block] : []),
  ];
}
