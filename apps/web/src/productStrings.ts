import { ETHANOL_LOW_RISK_ABOVE, type Causality, type CellState, type DurabilityChoice, type MicroCategory, type MisuseKey, type StabilityMatch } from '@pc/engine';
import { STANDARD_PRECAUTIONS } from './labelStrings';

/** Wording of the finished product records (tab 4b and Part A). Sources: Decision 2013/674/EU sections 3.1 to 3.10; SCCS Notes of Guidance 12th revision, Appendix 9. */

export const MICRO_CATEGORY_LABEL: Record<MicroCategory, string> = {
  'low-risk': '(1) Low microbiological risk (for example more than 20 % alcohol, organic solvents, high or low pH): no challenge test and no finished-product tests, a scientific justification is required',
  'single-use': '(2) Single-use products and products that cannot be opened: finished-product tests only, a scientific justification is required',
  other: '(3) All other products: a preservation challenge test and finished-product tests',
};
export const MICRO_SOURCE = 'Decision 2013/674/EU, section 3.3.2, and SCCS Notes of Guidance 12th revision, Appendix 9, pp.148 to 149';

export const DURABILITY_LABEL: Record<DurabilityChoice, string> = {
  'minimum-durability': 'Date of minimum durability ("best used before the end of")',
  pao: 'Period after opening (PAO), where durability exceeds 30 months',
};
export const DURABILITY_SOURCE = 'Regulation (EC) No 1223/2009, Article 19(1)(c); docs/rules.md section 12.4';

export const STABILITY_MATCH_TEXT: Record<StabilityMatch, string | undefined> = {
  'no-study': undefined,
  'no-version': 'The study is not linked to a saved formula version: there is no evidence that the tested composition is the marketed one (Decision 3.2.3 (1)).',
  same: undefined,
  'different-formula': 'The formula now in the project differs from the formula that was tested: the study may not cover the product as it is now (Decision 3.2.3 (1)).',
  'unsaved-edits': 'The working copy of the formula has unsaved edits since the tested version was saved: the study may not cover the product as it is now.',
};

export const CAUSALITY_LABEL: Record<Causality, string> = {
  'very-likely': 'very likely', likely: 'likely', 'not-clearly-attributable': 'not clearly attributable', unlikely: 'unlikely',
};
export const CELL_STATE_LABEL: Record<CellState, string> = { missing: 'missing', data: 'data, with source', 'not-relevant': 'not relevant, justified', ifra: 'addressed by an IFRA Standard (assessor)' };
export const CELL_CODE: Record<CellState, string> = { missing: '-', data: 'D', 'not-relevant': 'N', ifra: 'I' };

export const MISUSE_LABEL: Record<MisuseKey, string> = { ingestion: 'Ingestion', eyes: 'Contact with the eyes', children: 'Use by or access of children', ignition: 'Ignition (the product contains ethanol)' };
export const WARNING_OPTIONS: { id: string; label: string }[] = [
  ...STANDARD_PRECAUTIONS.map((s) => ({ id: s.id, label: `${s.en} (Part B section 2)` })),
  { id: 'none', label: 'No warning: give the reason in the description' },
];
export const warningLabel = (id: string | undefined): string => WARNING_OPTIONS.find((w) => w.id === id)?.label ?? 'not linked';

export const ATTACHMENT_WARNING = 'The file is kept in this browser on this device only. It is not in the project file: keep the original.';

/** A draft justification for the assessor, built from the recorded ethanol content. It states no conclusion and quotes no standard. */
export function microDraft(ethanolPercent: number | undefined, susceptible: string[]): string | undefined {
  if (ethanolPercent === undefined || !(ethanolPercent > ETHANOL_LOW_RISK_ABOVE)) return undefined;
  return [
    `Draft for the safety assessor to validate in Part B. The finished product is a fine fragrance with an ethanol content of ${ethanolPercent} % w/w, which is above ${ETHANOL_LOW_RISK_ABOVE} %.`,
    'It is placed in the category of low microbiological risk products of Decision 2013/674/EU, section 3.3.2 (1): products with an alcohol content above 20 % are given there as an example, and for them neither a preservation challenge test nor microbiological quality tests on the finished product are necessary, while a scientific justification is to be provided.',
    'The SCCS Notes of Guidance (12th revision), Appendix 9, p.148, name an alcohol content above 20 % as a justified case in which end product testing is not necessary.',
    susceptible.length
      ? `Raw materials (Decision 3.3.1): the formula contains materials that the assessor may need to look at because they may support microbial growth: ${susceptible.join(', ')}.`
      : 'Raw materials (Decision 3.3.1): the formula consists of organic materials and ethanol; the owner states which, if any, are water-based, protein-rich or of plant or animal origin.',
    'The justification rests on the ethanol content being kept at or above the stated value in every batch.',
  ].join(' ');
}

export const GMP_REFERENCE = 'Good manufacturing practice: EN ISO 22716 (the content of the standard is not held or reproduced here; the owner states how it is followed). NoG Appendix 9, p.150.';
export const SECTION_BANNER = 'The software records the evidence; it does not judge it. Every item is for the safety assessor to validate in Part B.';
