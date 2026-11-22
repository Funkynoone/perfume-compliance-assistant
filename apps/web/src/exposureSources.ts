/**
 * Published figures an assessor can use for the exposure to a fine fragrance, each with its citation and limits.
 * The software does not rank or choose: the SCCS Notes of Guidance have NO fine fragrance row for the daily amount.
 * Page numbers are the printed page numbers of the document.
 */
export interface ExposureSource {
  id: string;
  title: string;
  citation: string;
  /** what product type the figures were measured or set for */
  covers: string;
  /** exact figures as printed */
  numbers: string[];
  /** what selecting this source fills in. Nothing else is touched. */
  fills: { dailyAmountG?: number; retention?: number };
  kind: 'direct' | 'analogy' | 'partial' | 'to-read';
  limitations: string[];
}

const NOG = 'SCCS Notes of Guidance for the Testing of Cosmetic Ingredients and their Safety Evaluation, 12th revision (SCCS/1647/22, corrigendum 2)';
const IFRA = 'IFRA, Guidance for the use of the IFRA Standards, 51st Amendment';

export const EXPOSURE_SOURCES: ExposureSource[] = [
  {
    id: 'sccs-t4-edt',
    title: 'SCCS Table 4: eau de toilette spray (skin surface area and frequency)',
    citation: `${NOG}, Table 4, p.29 (Bremmer et al., 2006a, 2006b)`,
    covers: 'Fragrances: eau de toilette spray',
    numbers: ['Surface area for application (SSA): 200 cm2', 'Body areas, as printed: total body area', 'Frequency of application: 1/day'],
    fills: {},
    kind: 'partial',
    limitations: ['Gives an area and a frequency only: no amount in g/day and no loading in mg/cm2, so it cannot produce a daily amount by itself.', 'The printed "total body area" next to 200 cm2 looks inconsistent (the same table gives 17500 cm2 for total body area elsewhere); read the table before relying on it.', 'Tables 3A (p.27) and 3B (p.28) contain no fragrance row.'],
  },
  {
    id: 'sccs-t4-perfume',
    title: 'SCCS Table 4: perfume spray (skin surface area and frequency)',
    citation: `${NOG}, Table 4, p.29 (Bremmer et al., 2006a, 2006b)`,
    covers: 'Fragrances: perfume spray',
    numbers: ['Surface area for application (SSA): 100 cm2', 'Body areas, as printed: area hands', 'Frequency of application: 1/day'],
    fills: {},
    kind: 'partial',
    limitations: ['Area and frequency only, no daily amount.', 'The printed body area (hands) is odd for a perfume; read the table itself.'],
  },
  {
    id: 'sccs-t3a-deo-spray',
    title: 'SCCS Table 3A: deodorant spray (a spray product, NOT a fine fragrance)',
    citation: `${NOG}, Table 3A, p.27 and its footnote 3 (Hall et al., 2007, 2011; Steiling et al., 2012)`,
    covers: 'Deodorant spray, measured as the product leaving the can',
    numbers: ['Estimated daily amount applied qx: 6.54 g/d', 'Relative daily amount qx/bw: 93.7 mg/kg bw/d', 'Retention factor fret: 1.00', 'Calculated daily exposure Eproduct: 6.54 g/d', 'Footnote 3: dermal fractions of 23.5 % (ethanol-based sprays) and 11.4 % (non-ethanol-based sprays) are available for dermal exposure'],
    fills: { dailyAmountG: 6.54, retention: 1 },
    kind: 'analogy',
    limitations: ['A different product: used only as an analogy. The assessor must justify using it for a perfume.', 'The value includes the inhaled fraction and was measured at the can, so it is likely to overstate dermal exposure from a pump perfume.', 'Footnote 3 gives dermal fractions for sprays that the assessor may apply instead of the default absorption; the software does not apply them.'],
  },
  {
    id: 'sccs-retention-leave-on',
    title: 'SCCS retention factor for leave-on cosmetics',
    citation: `${NOG}, section 3-3.4.1.1, p.21 and Table 3A, p.27`,
    covers: 'Leave-on skin products (creams, body lotion, deodorants, make-up)',
    numbers: ['"For leave-on cosmetics (e.g. creams, body lotion, etc.), mostly a fraction of 1 (100%) is used"', 'Table 3A: fret 1.00 for all leave-on rows'],
    fills: { retention: 1 },
    kind: 'partial',
    limitations: ['Retention only: no daily amount.', 'Set for creams and similar leave-on products; evaporation of the ethanol from a perfume is not considered in the table. Using a value below 1 needs the assessor\'s own justification.'],
  },
  {
    id: 'ifra-qra2-cat4',
    title: 'IFRA QRA2 Category 4 (fine fragrance products): consumer exposure level',
    citation: `${IFRA}, Table 6, p.28 of 73 (IFRA QRA2, Creme RIFM aggregate exposure model)`,
    covers: 'IFRA QRA2 Category 4: fine fragrance products',
    numbers: ['Calculated Consumer Exposure Level (CEL): 2.21 mg/cm2/day', 'SAF: 100', 'QRA2 aggregate adjustment factor: 0.95'],
    fills: {},
    kind: 'partial',
    limitations: ['A per-area value built for the skin sensitisation risk assessment, not a daily mass in g/day: converting it needs a skin surface area, and the assessor must read the IFRA/RIFM method first.', 'The software does not convert it.'],
  },
  {
    id: 'to-read',
    title: 'Habits and practices studies and RIFM aggregate exposure work (to read, figures not extracted)',
    citation: 'Hall et al., Food Chem Toxicol 2007;45:2097-2108 and 2011;49:408-422 (Cosmetics Europe habits and practices); Safford et al., Regul Toxicol Pharmacol 2015;72:673-682 (DOI 10.1016/j.yrtph.2015.05.017); Comiskey et al., 2015 and 2017 (novel database for exposure to fragrance ingredients; integrating habits and practices data); Steiling et al., 2012 and 2014',
    covers: 'Personal care and cosmetic products, including fragrance products (the exact product list and amounts must be read in the papers)',
    numbers: ['No figure was taken from these papers by the software.'],
    fills: {},
    kind: 'to-read',
    limitations: ['Copies hosted on the RIFM Fragrance Material Safety Resource reserve text and data mining, so the software did not read them; the assessor reads the papers and types the value with its citation.', 'The SCCS Notes of Guidance take their Table 3A values from Hall et al. 2007 and 2011.'],
  },
];

export const exposureSourceById = (id: string) => EXPOSURE_SOURCES.find((s) => s.id === id);

/** The text stored as the citation of the field when a source is selected. */
export function citationFor(s: ExposureSource, field: 'dailyAmountG' | 'retention'): string {
  return `${s.citation}: ${s.numbers.join('; ')}`.slice(0, 600) + (field === 'dailyAmountG' && s.kind === 'analogy' ? ' [used by analogy, justification: see assessor review]' : '');
}
