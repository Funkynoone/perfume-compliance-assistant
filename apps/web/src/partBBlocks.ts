import { DOC_STATUS_LABEL, effectsByYear } from '@pc/engine';
import type { Analysis, Project } from './analysis';
import type { Block } from './report';
import { SECTION_TITLE, partASections } from './productStatus';
import { versionLabel } from './versionBasics';

/** Part B, Decision 2013/674/EU section 4. The software words the structure and pulls in what it holds; the assessor writes every conclusion. */

export const CONCLUSION_OPTIONS = ['safe', 'safe with restrictions', 'not safe'];
export const LEGAL_FRAMEWORK_LINE = 'Legal framework of the assessment: Regulation (EC) No 1223/2009 on cosmetic products, Article 3 (Decision 2013/674/EU, section 4.1).';

export function conclusionBlocks(): Block[] {
  return [
    { t: 'p', text: LEGAL_FRAMEWORK_LINE },
    { t: 'p', text: 'The conclusion states whether the product is safe, safe with restrictions or not safe for human health under normal or reasonably foreseeable conditions of use (Decision 4.1). The assessor ticks one box and writes the conclusion; the software ticks nothing.' },
    { t: 'check', items: CONCLUSION_OPTIONS },
    { t: 'fill', label: 'Conclusion of the safety assessor', hint: 'Left blank on purpose.' },
  ];
}

/** 3.6: safety evaluation of substances and mixtures (4.3.1). */
export function substanceEvaluationBlocks(a: Analysis): Block[] {
  const compounds = a.formulaMaterials.filter((m) => m.type === 'mixture' || m.type === 'base');
  return [
    { t: 'p', text: 'Three steps (Decision 4.3.1): (1) hazard characterisation of the substances and mixtures, with the profile matrix of Part A section 8; (2) assessment of the local and systemic exposure, considering absorption data, with Part A sections 6 and 7; (3) risk assessment of systemic effects (the margin of safety in 3.4) and of local effects such as skin allergy and skin irritation.' },
    { t: 'fill', label: '(1) Hazard characterisation of the substances and mixtures' },
    { t: 'fill', label: '(2) Local and systemic exposure, considering absorption data' },
    { t: 'fill', label: '(3) Risk assessment: systemic effects (margin of safety) and local effects (skin allergy, skin irritation)' },
    { t: 'h3', text: 'Fragrance compounds with a confidential composition (Decision 4.3.1)' },
    compounds.length
      ? { t: 'table', head: ['Material', 'Type', 'Supplier safety assessment of the compound', 'Supplier'], rows: compounds.map((m) => [m.name, m.type, DOC_STATUS_LABEL[m.documents.find((d) => d.kind === 'FRAGRANCE_ASSESSMENT')?.status ?? 'missing'], m.supplier ?? '']) }
      : { t: 'p', text: 'No mixture or base is bought as a fragrance compound in this formula.' },
    { t: 'fill', label: 'Assessor line on the supplier safety assessments: taken into account at the concentration and exposure pattern of this product, or not accepted' },
  ];
}

/** 3.7: safety evaluation of the cosmetic product (4.3.2). */
export function productEvaluationBlocks(a: Analysis, p: Project): Block[] {
  const secs = partASections(p, a);
  const line = (id: 'A2' | 'A3' | 'A4') => { const x = secs.find((s) => s.id === id)!; return [SECTION_TITLE[id], x.state === 'provided' ? 'records provided' : x.state === 'justified' ? `not relevant: ${x.justification}` : 'MISSING', x.detail]; };
  return [
    { t: 'p', text: 'Three aspects (Decision 4.3.2): (1) summary of the risk assessment of the individual substances and mixtures; (2) additional assessment of the formulated product, which cannot be done substance by substance; (3) other factors that influence the assessment.' },
    { t: 'fill', label: '(1) Summary of the risk assessment of the individual substances and mixtures (local and systemic effects)' },
    { t: 'fill', label: '(2) Formulated product: skin compatibility, combination effects (for example one ingredient raising the absorption of another), interaction with the packaging, chemical reactions between the ingredients' },
    { t: 'p', text: '(3) Other factors: stability, microbiological quality, packaging and labelling including use instructions and precautions. What Part A holds for them:' },
    { t: 'table', head: ['Part A section', 'State of the records', 'Detail'], rows: [line('A2'), line('A3'), line('A4')] },
    { t: 'fill', label: '(3) Other factors: assessor reasoning on stability, microbiology, packaging and labelling' },
    { t: 'p', tone: 'muted', text: 'For a product intended for children under three years, or exclusively for external intimate hygiene, the Decision asks for a specific assessment. This product is not so intended unless the assessor states otherwise.' },
    { t: 'fill', label: 'Whether the assessor accepts, rejects or accepts under specific conditions the formulation' },
  ];
}

/** 3.8: when the assessment must be reviewed and updated (4.3.2). The first three are tied to what the software tracks; the last two are for the assessor. */
export function reassessmentBlocks(a: Analysis, p: Project, hash: string): Block[] {
  const years = effectsByYear(p.product.effects.entries);
  const outdated = p.snapshot ? (p.snapshot.hash === hash ? 'inputs unchanged since the review was frozen' : `OUTDATED: the inputs changed since the review was frozen on ${p.snapshot.date}`) : 'no review frozen yet';
  return [
    { t: 'p', text: 'The assessment is reviewed and, if necessary, updated when the law changes and when one of the circumstances of Decision 4.3.2 applies. The first three rows are followed by the software through the input hash; the last two are for the assessor.' },
    { t: 'table', head: ['Circumstance (Decision 4.3.2)', 'What the software tracks', 'Now'], rows: [
      ['Change in the legal requirements (for example a restriction of a substance in the formula)', 'The data pack versions and hashes (IFRA, Annex III allergens, EU Annexes II to VI) are part of the input hash', outdated],
      ['(a) New scientific findings and toxicological data on the substances', 'Points of departure, exposure settings and the profile matrix are part of the input hash', outdated],
      ['(b) Changes in the formulation or in the specifications of raw materials', 'The formula, the materials, their specifications and the product records are part of the input hash', `${versionLabel(p)}; ${outdated}`],
      ['(c) Changes in the conditions of use', 'Entered by the assessor: the conditions of use are recorded in Part A section 5 and 6 (part of the input hash), but whether they changed is for the assessor', 'assessor field below'],
      ['(d) A rising trend in nature, severity or frequency of undesirable effects, in normal use and in misuse', years.length ? `Counts per year from the log: ${years.map((y) => `${y.year}: ${y.total} (${y.serious} serious)`).join('; ')}. The log is not part of the input hash` : 'The log of Part A section 9 is empty. It is not part of the input hash', 'assessor field below'],
    ] },
    { t: 'fill', label: '(c) Conditions of use: changed since the assessment? Date and note' },
    { t: 'fill', label: '(d) Undesirable effects: is there a rising trend? Date and note' },
  ];
}

/** 4: credentials (4.4). The fields stay empty; the software fills in nothing. */
export function credentialBlocks(): Block[] {
  return [
    { t: 'fields', labels: ['Name of the safety assessor', 'Address', 'Qualification (Article 10(2) diploma)', 'Institution', 'Date', 'Signature'] },
    { t: 'p', text: 'Proof of the assessor\'s qualification is attached (Decision 4.4, Article 10(2)):' },
    { t: 'check', items: ['Copy of the diploma or other evidence of formal qualifications (pharmacy, toxicology, medicine or a similar discipline)', 'Where the qualification was obtained in a third country: proof that a Member State recognises the course as equivalent'] },
    { t: 'p', tone: 'muted', text: 'The result is signed with the date of preparation, or issued by an electronic release that links the assessor, the formulation and the date (Decision 4.4).' },
  ];
}
