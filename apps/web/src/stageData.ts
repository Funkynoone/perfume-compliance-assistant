/**
 * Resource file: the stages of the cosmetic product safety report (CPSR) and the PIF, in order, with where each rule comes from.
 * Plain data, no imports, so that scripts/links-check.mjs can read it. The status of each stage is computed in stages.ts.
 *
 * Every reference names a document, the section as printed, and for the SCCS Notes of Guidance the PRINTED page (PDF page = printed page + 4).
 * Nothing here is a conclusion. English only: this text is for the assessor, it does not end up on a label.
 */
export type StageWho = 'owner' | 'assessor' | 'both';
export type StageTab = 'formula' | 'library' | 'suppliers' | 'results' | 'tox' | 'product' | 'docs' | 'review' | 'packs' | 'whatif' | 'substances' | 'limits';
export type SourceId = 'decision' | 'reg1223' | 'reg1545' | 'nog12' | 'cpnp' | 'warenwet' | 'nvwa' | 'ifra-guidance' | 'iso-29621' | 'iso-17516' | 'iso-22716' | 'ctfa-colipa' | 'sue-guidelines' | 'rules';

export interface SourceInfo {
  id: SourceId;
  title: string;
  /** a link that was opened and checked; absent when there is none */
  url?: string;
  /** how the link was checked on LINKS_CHECKED */
  checked?: 'browser' | 'script';
  paywalled?: boolean;
  /** why there is no link, or a caveat */
  note?: string;
}

export const LINKS_CHECKED = '2026-10-22';
export const NOG_PDF_OFFSET = 4;

export const SOURCES: Record<SourceId, SourceInfo> = {
  decision: { id: 'decision', title: 'Commission Implementing Decision 2013/674/EU (Guidelines on Annex I to Regulation (EC) No 1223/2009)', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013D0674', checked: 'browser', note: 'The page has no section anchors: the section number is given.' },
  reg1223: { id: 'reg1223', title: 'Regulation (EC) No 1223/2009 on cosmetic products, consolidated version of 18.05.2026', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02009R1223-20260518', checked: 'browser', note: 'That 18.05.2026 is still the newest consolidation is not verified (docs/rules.md 2c).' },
  reg1545: { id: 'reg1545', title: 'Commission Regulation (EU) 2023/1545 (fragrance allergens)', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023R1545', checked: 'browser' },
  nog12: { id: 'nog12', title: 'SCCS Notes of Guidance for the testing of cosmetic ingredients and their safety evaluation, 12th revision (SCCS/1647/22, corrigendum 2)', url: 'https://health.ec.europa.eu/system/files/2023-12/sccs_o_273_final.pdf', checked: 'script', note: 'The PDF at this link is byte-identical to the copy read for this project (sha256 811c669b...). The #page= jump depends on the PDF viewer; the printed page is always shown.' },
  cpnp: { id: 'cpnp', title: 'Commission CPNP user guide (last updated 24 May 2017)', url: 'https://ec.europa.eu/docsroom/documents/29563/attachments/1/translations/en/renditions/pdf', checked: 'script', note: 'Redirects to the PDF. The guide is dated 2017: the current portal screens were not checked.' },
  warenwet: { id: 'warenwet', title: 'Warenwetbesluit cosmetische producten 2011 (BWBR0029746)', url: 'https://wetten.overheid.nl/BWBR0029746', checked: 'script' },
  nvwa: { id: 'nvwa', title: 'NVWA: checklist etiketteringsverplichtingen cosmetica en spuitbussen (guidance, not law)', url: 'https://www.nvwa.nl/onderwerpen/productveiligheid/cosmetica/checklist-etiketteringsverplichtingen-cosmetica', checked: 'script' },
  'ifra-guidance': { id: 'ifra-guidance', title: 'IFRA Guidance for the Use of IFRA Standards, 51st Amendment', note: 'No public link is recorded in this project: reference only. Page numbers are those recorded in docs/rules.md 12.6.' },
  'iso-29621': { id: 'iso-29621', title: 'EN ISO 29621 (microbiological risk assessment of cosmetic products)', paywalled: true, note: 'Paywalled, not read. Cited by the SCCS Notes of Guidance, Appendix 9.' },
  'iso-17516': { id: 'iso-17516', title: 'EN ISO 17516:2014 (cosmetics, microbiology, microbiological limits)', paywalled: true, note: 'Paywalled, not read. The limits are quoted in the SCCS Notes of Guidance, Table A.9.' },
  'iso-22716': { id: 'iso-22716', title: 'EN ISO 22716 (cosmetics, good manufacturing practice)', paywalled: true, note: 'Paywalled, not read. Its listing as a harmonised standard rests on a secondary source (docs/rules.md 12.2).' },
  'ctfa-colipa': { id: 'ctfa-colipa', title: 'CTFA and COLIPA, Guidelines on Stability Testing of Cosmetic Products (March 2004)', note: 'Named in the reference list of Decision 2013/674/EU; no link verified, so none is given.' },
  'sue-guidelines': { id: 'sue-guidelines', title: 'Commission guidelines on the reporting of serious undesirable effects', note: 'Named in Decision 2013/674/EU, section 3.9; no link verified, so none is given.' },
  rules: { id: 'rules', title: 'docs/rules.md of this project', note: 'A file in the project folder, no link.' },
};

export interface RefData {
  source: SourceId;
  /** section, point or article, as printed */
  where: string;
  /** printed page of the first page cited (SCCS Notes of Guidance only) */
  printedPage?: number;
  /** printed pages as shown, for example "88 to 89" */
  pages?: string;
  /** what the passage says, in one line */
  why: string;
}

export interface StageData {
  id: string;
  number: string;
  title: string;
  who: StageWho;
  steps: string[];
  evidence: string[];
  appTab: StageTab;
  alsoTabs?: StageTab[];
  /** what the app holds for this stage today, and what it does not */
  appNote: string;
  refs: RefData[];
}

const D = (where: string, why: string): RefData => ({ source: 'decision', where, why });
const R = (where: string, why: string): RefData => ({ source: 'reg1223', where, why });
const N = (where: string, printedPage: number, pages: string, why: string): RefData => ({ source: 'nog12', where, printedPage, pages, why });

export const STAGE_DATA: StageData[] = [
  {
    id: 'S0', number: 'S0', title: 'Preparation', who: 'owner', appTab: 'formula', alsoTabs: ['library', 'suppliers'],
    steps: [
      'Enter the formula and confirm the identity of every material.',
      'Request the safety data sheet, the IFRA certificate (51st Amendment), the allergen declaration and the certificate of analysis from each supplier, and a composition for every natural, mixture and base.',
      'Record each safety data sheet (section 3) so that the CAS number counts as verified.',
      'For each fragrance compound ask the supplier for its name, code and identity, the regulated substances in it and, if it is confidential, the supplier\'s own safety assessment.',
    ],
    evidence: ['Safety data sheet per material, with its date', 'IFRA certificate of conformity (51st Amendment)', 'Allergen declaration', 'Certificate of analysis', 'Composition of naturals, mixtures and bases', 'Supplier safety assessment of a confidential fragrance compound'],
    appNote: 'Tabs 1, 2 and 2b hold all of this, including the supplier safety assessment of a fragrance compound and the packaging declaration.',
    refs: [
      D('section 3.1', 'A fragrance compound is identified by name, code and supplier; the regulated substances in it are disclosed to the responsible person and the assessor.'),
      D('section 4.3.1', 'For a confidential fragrance compound the supplier\'s safety assessment can be provided with a supporting document.'),
      R('Article 10(1) and Article 11', 'The responsible person ensures a safety assessment and a CPSR, and keeps the product information file.'),
      N('section 3-6.1', 94, '94 to 95', 'Multi-constituent natural ingredients: composition varies, and the allergens in them have to be considered.'),
    ],
  },
  {
    id: 'A1', number: 'A1', title: 'Part A 1. Quantitative and qualitative composition of the cosmetic product', who: 'both', appTab: 'results', alsoTabs: ['library', 'product'],
    steps: [
      'Give the full composition of the finished product: concentrate, denatured ethanol and its denaturant, water and any other ingredient, with the function of each and the percentage by weight.',
      'Do not give ranges without a justification; list substances that arrive indirectly (for example inside naturals).',
      'Give the specification of each well-defined substance.',
    ],
    evidence: ['Formula as weighed', 'Supplier compositions of naturals, mixtures and bases', 'Denatured ethanol safety data sheet and denaturant'],
    appNote: 'The concentrate is computed from the formula. The denatured ethanol, water and any other ingredient of the finished product, the ethanol content and the function of each material are recorded in tab 4b.',
    refs: [R('Annex I, Part A, point 1', 'Quantitative and qualitative composition of the cosmetic product.'), D('section 3.1', 'Exact composition, function of each substance, no ranges without justification, indirectly added substances.')],
  },
  {
    id: 'A2', number: 'A2', title: 'Part A 2. Physical/chemical characteristics and stability of the cosmetic product', who: 'both', appTab: 'product',
    steps: [
      'Set the specification of each raw material and of the finished product (for example appearance, colour, odour, density, flash point, ethanol content) with the method and the limits.',
      'Show that the product is stable in its final pack. The assessor sets the protocol; the tested composition must be the marketed one.',
      'Decide the date of minimum durability or the period after opening and justify it.',
    ],
    evidence: ['Raw material specifications and methods', 'Finished product specification with limits and results', 'Stability test description and results, with the formula version tested'],
    appNote: 'Tab 4b records the raw material and finished product specifications and the stability study with the formula version tested. Whether they are adequate is for the assessor.',
    refs: [
      R('Annex I, Part A, point 2', 'Physical/chemical characteristics and stability of the cosmetic product.'),
      D('sections 3.2.1, 3.2.2 and 3.2.3', 'Specifications of substances, of the finished product with limits, and the stability study including the period after opening.'),
      { source: 'ctfa-colipa', where: 'named in the reference list of the Decision', why: 'The stability testing guideline that the Decision names. The Notes of Guidance 12th revision have no finished-product stability section, so they are not cited here.' },
    ],
  },
  {
    id: 'A3', number: 'A3', title: 'Part A 3. Microbiological quality', who: 'both', appTab: 'product',
    steps: [
      'Place the product in one of the three categories of the Decision. A product with more than 20 % alcohol is low risk: no challenge test and no finished-product tests, but a scientific justification is required.',
      'Write the justification and state the ethanol content it rests on; add a note on the microbiological quality of the raw materials.',
      'Refer to good manufacturing practice (EN ISO 22716).',
    ],
    evidence: ['Ethanol content in % w/w of the finished product', 'Written scientific justification', 'Microbiological quality statements of raw materials'],
    appNote: 'Tab 4b records the microbiological category, the justification drafted from your ethanol content, and the results the category needs. The assessor validates it in Part B.',
    refs: [
      R('Annex I, Part A, point 3', 'Microbiological quality.'),
      D('sections 3.3, 3.3.1 and 3.3.2', 'Three product categories; alcohol content above 20 % is low risk, a scientific justification is to be provided.'),
      N('Appendix 9, alcohol content, Table A.9, good manufacturing practice', 148, '148 to 150', 'Guideline on the microbiological quality of the finished product; limits table on p.149, good manufacturing practice on p.150.'),
      { source: 'iso-29621', where: 'cited in Appendix 9', why: 'Risk assessment standard cited by the Notes of Guidance.' },
      { source: 'iso-17516', where: 'cited in Table A.9', why: 'Source of the microbiological limits in Table A.9.' },
      { source: 'iso-22716', where: 'good manufacturing practice', why: 'Harmonised standard that gives the presumption of conformity with Article 8.' },
    ],
  },
  {
    id: 'A4', number: 'A4', title: 'Part A 4. Impurities, traces, information about the packaging material', who: 'both', appTab: 'results', alsoTabs: ['suppliers', 'product'],
    steps: [
      'Collect the purity and the known impurities of each material.',
      'If a prohibited substance is present as a trace, provide evidence that it is technically unavoidable and keep it as low as reasonably achievable; the assessor decides whether the level is acceptable.',
      'Describe the packaging in direct contact with the product (bottle, pump, cap, gasket) and the evidence that it is suitable.',
    ],
    evidence: ['Certificates of analysis and specifications', 'Justification and evidence for traces of prohibited substances', 'Packaging declarations'],
    appNote: 'The app lets the assessor record a justification for a prohibited substance that is found. Tab 4b records impurities per material, the packaging components and the evidence of technical unavoidability.',
    refs: [
      R('Annex I, Part A, point 4', 'Impurities, traces, information about the packaging material.'),
      D('sections 3.4.1, 3.4.2 and 3.4.3', 'Purity, evidence of the technical unavoidability of traces of prohibited substances, relevant characteristics of the packaging; Regulation (EC) No 1935/2004 may help.'),
      R('Article 17', 'A technically unavoidable, non-intended trace of a prohibited substance is permitted if the product conforms with Article 3.'),
      { source: 'ifra-guidance', where: 'section 1.4', printedPage: 13, why: 'Prohibitions and traces: ALARA under good manufacturing practice; the responsibility lies with the producer and the manufacturer.' },
    ],
  },
  {
    id: 'A5', number: 'A5', title: 'Part A 5. Normal and reasonably foreseeable use', who: 'both', appTab: 'product',
    steps: [
      'Describe the intended use: a leave-on fine fragrance applied to the skin by spray.',
      'Describe foreseeable use and misuse (for example children, eyes, ingestion, ignition) and the packaging artwork.',
      'Link each point to a warning or instruction in Part B.',
    ],
    evidence: ['Description of use and misuse', 'Packaging artwork or a photograph'],
    appNote: 'Part A section 5 states the product type; tab 4b records the use, the misuse with a linked warning, the exposure conditions and the artwork.',
    refs: [R('Annex I, Part A, point 5', 'Normal and reasonably foreseeable use.'), D('section 3.5', 'Normal and foreseeable use, misuse, packaging artwork and the link to the warnings.')],
  },
  {
    id: 'A6', number: 'A6', title: 'Part A 6. Exposure to the cosmetic product', who: 'assessor', appTab: 'tox',
    steps: [
      'Choose the daily amount, the retention factor, the skin area and the frequency of application, and cite the source of each number.',
      'Note that the Notes of Guidance have no fine fragrance row in Tables 3A and 3B; Table 4 gives an area and a frequency for eau de toilette and perfume spray, not an amount.',
      'For a spray, record the inhalation parameters or state that the inhalation route is not assessed.',
    ],
    evidence: ['Cited source for the daily amount', 'Retention, area and frequency with citations', 'Inhalation parameters for a spray'],
    appNote: 'Tab 4 holds the exposure settings with a citation for every number. There is no default daily amount for a fine fragrance, by design. Inhalation is not modelled.',
    refs: [
      R('Annex I, Part A, point 6', 'Exposure to the cosmetic product.'),
      D('section 3.6', 'List of the parameters to consider.'),
      N('Table 3A', 27, '27', 'Retention factors and daily amounts; no fine fragrance row.'),
      N('Table 3B', 28, '28', 'Amounts for further product types; no fine fragrance row.'),
      N('Table 4', 29, '29', 'Skin surface area and frequency per product type, including eau de toilette spray and perfume spray.'),
      N('section 3-3.4.2.3', 30, '30', 'Inhalation parameters for sprays.'),
    ],
  },
  {
    id: 'A7', number: 'A7', title: 'Part A 7. Exposure to the substances', who: 'assessor', appTab: 'tox',
    steps: [
      'Compute the systemic exposure dose (SED) of each substance from its level in the product, the daily amount, the retention, the absorption and the body weight.',
      'For a spray consider the inhalation route as well; the app does not model it.',
    ],
    evidence: ['Level of each substance in the product', 'Exposure settings with sources', 'Dermal absorption data if available'],
    appNote: 'Tab 4 computes the SED by the percentage method once the exposure settings are complete. Inhalation is not computed.',
    refs: [R('Annex I, Part A, point 7', 'Exposure to the substances.'), D('section 3.7', 'How to determine the exposure to each substance.'), N('section 3-3.5.4', 42, '42 to 44', 'Equations for the systemic exposure dose, dermal and inhalation.')],
  },
  {
    id: 'A8', number: 'A8', title: 'Part A 8. Toxicological profile of the substances', who: 'assessor', appTab: 'tox', alsoTabs: ['product'],
    steps: [
      'For each substance gather the toxicological information for the relevant endpoints, the routes of absorption and the sources (Decision 3.8.1 to 3.8.7).',
      'Enter a point of departure with its source and calculate the margin of safety; it should be at least 100.',
      'Address local effects and skin sensitisation; use TTC only as a screening step, with its criteria.',
    ],
    evidence: ['Study reports, opinions or dossiers with the points of departure', 'IFRA certificates where the assessor relies on an IFRA Standard'],
    appNote: 'Tab 4 holds points of departure typed by the assessor with their source, and an optional TTC screen. The toxicological profile matrix (one cell per substance and endpoint) is in tab 4b. No toxicity data ship with the app.',
    refs: [
      R('Annex I, Part A, point 8', 'Toxicological profile of the substances.'),
      D('sections 3.8.1 to 3.8.7', 'Toxicological profile, routes of absorption, systemic effects and the margin of safety (3.8.4), read-across, sources of information.'),
      N('section 3-5.1', 87, '87 to 89', 'Point of departure, adjustments and the margin of safety; a margin of 100 is the reference.'),
      N('section 3-5.2', 91, '91 to 93', 'Threshold of toxicological concern: thresholds, criteria and exclusions.'),
    ],
  },
  {
    id: 'A9', number: 'A9', title: 'Part A 9. Undesirable effects and serious undesirable effects', who: 'both', appTab: 'product',
    steps: [
      'Collect the data on undesirable effects of this product, or of similar products, from the market and the literature.',
      'Report any serious undesirable effect to the competent authority without delay, and keep a log.',
    ],
    evidence: ['Log of undesirable effects with dates, batches and outcome', 'Notifications to the authority'],
    appNote: 'Tab 4b holds the log of undesirable effects, with counts per year.',
    refs: [
      R('Annex I, Part A, point 9', 'Undesirable effects and serious undesirable effects.'),
      D('section 3.9', 'What to collect and report.'),
      R('Article 23', 'Serious undesirable effects are notified without delay to the competent authority.'),
      { source: 'sue-guidelines', where: 'named in section 3.9 of the Decision', why: 'Reporting guidelines for serious undesirable effects.' },
    ],
  },
  {
    id: 'A10', number: 'A10', title: 'Part A 10. Information on the cosmetic product', who: 'both', appTab: 'product',
    steps: [
      'State the animal testing data (Article 11(2)(e)) and refer to the supplier safety assessments that were used.',
      'Add any other relevant information, for example claims.',
    ],
    evidence: ['Animal testing statement from the manufacturer and suppliers', 'Supplier safety assessments'],
    appNote: 'Tab 4b records the animal testing statement and the references to supplier safety assessments; the PIF index still holds the template.',
    refs: [R('Annex I, Part A, point 10', 'Other information on the cosmetic product.'), D('section 3.10', 'Other relevant information, including animal testing.'), R('Article 11(2)(e)', 'Data on animal testing by the manufacturer, agents or suppliers, including for third countries.')],
  },
  {
    id: 'B1', number: 'B1', title: 'Part B 1. Assessment conclusion', who: 'assessor', appTab: 'review',
    steps: [
      'State whether the product is safe, safe with restrictions or not safe under normal or reasonably foreseeable conditions of use.',
      'Name the legal framework, in particular Regulation (EC) No 1223/2009.',
    ],
    evidence: ['The assessor\'s own judgement, written by the assessor'],
    appNote: 'The app never writes the conclusion: Part B lists the three options as printed in the Decision and the legal framework line, and leaves the boxes empty by design.',
    refs: [R('Annex I, Part B, point 1', 'Assessment conclusion.'), D('section 4.1', 'Safe, safe with restrictions or not safe; the legal framework is mentioned.')],
  },
  {
    id: 'B2', number: 'B2', title: 'Part B 2. Labelled warnings and instructions of use', who: 'assessor', appTab: 'docs', alsoTabs: ['review'],
    steps: [
      'Decide the warnings and the instructions of use, at least those required by Annexes III to VI.',
      'Check them against the label (stage L), including the Dutch text.',
    ],
    evidence: ['The warnings required by the Annex entries of the substances present', 'The label text'],
    appNote: 'Part B section 2 lists suggested lines in English and Dutch from the Annex data; the assessor accepts, changes or deletes each.',
    refs: [R('Annex I, Part B, point 2', 'Labelled warnings and instructions of use.'), D('section 4.2', 'Warnings and instructions, in particular those of Annexes III to VI.'), R('Article 19(1)(d)', 'Particular precautions, at least those listed in Annexes III to VI.')],
  },
  {
    id: 'B3', number: 'B3', title: 'Part B 3. Reasoning', who: 'assessor', appTab: 'review',
    steps: [
      'Explain the conclusion: the evaluation of the substances (hazard, local and systemic exposure, risk) and of the finished product (interactions, packaging, stability, microbiology, labelling).',
      'For a confidential fragrance compound refer to the supplier\'s safety assessment.',
    ],
    evidence: ['Parts A 1 to 10', 'The review record'],
    appNote: 'Part B 3 shows the Annex, IFRA, allergen and margin-of-safety tables, the Part A justifications to validate, the structure of 4.3.1 and 4.3.2 with the supplier safety assessments of fragrance compounds, and the re-assessment triggers. The reasoning itself is for the assessor.',
    refs: [R('Annex I, Part B, point 3', 'The reasoning that supports the assessment conclusion.'), D('sections 4.3, 4.3.1 and 4.3.2', 'Safety evaluation of the substances and of the finished product.')],
  },
  {
    id: 'B4', number: 'B4', title: 'Part B 4. Assessor\'s credentials and approval of Part B', who: 'assessor', appTab: 'review',
    steps: [
      'Enter name, qualification, address, date and signature, and attach proof of the qualification.',
      'The assessor must hold a diploma in pharmacy, toxicology, medicine or a similar discipline, or an equivalent course recognised by a Member State.',
    ],
    evidence: ['Diploma or equivalent evidence of formal qualifications'],
    appNote: 'The fields and the proof-of-qualification boxes are left empty in Part B by design. The review tab records the assessor\'s name and a frozen review.',
    refs: [R('Annex I, Part B, point 4', 'Assessor\'s credentials and approval of Part B.'), D('section 4.4', 'Credentials and approval.'), R('Article 10(2)', 'Who may carry out the safety assessment.')],
  },
  {
    id: 'P', number: 'P', title: 'PIF: product information file', who: 'owner', appTab: 'docs',
    steps: [
      'Describe the product so that the file can be attributed to it.',
      'Describe the method of manufacture and give the statement on good manufacturing practice (Article 8).',
      'Give proof of any effect claimed; state any animal testing by the manufacturer, agents or suppliers.',
      'Keep the file at the address on the label for ten years after the last batch is placed on the market.',
    ],
    evidence: ['Description of manufacture', 'GMP statement', 'Claims and their proof, if any', 'Animal testing statement'],
    appNote: 'The PIF index (Documents tab) lists the contents with templates. The manufacturing description and statements have no record in the app.',
    refs: [
      R('Article 11(1), (2) and (3)', 'Contents of the file, ten-year retention, readily accessible at the address on the label.'),
      R('Article 8', 'Good manufacturing practice; presumed where a harmonised standard is followed.'),
      { source: 'rules', where: 'section 12.2', why: 'What was and was not verified about the GMP statement.' },
    ],
  },
  {
    id: 'L', number: 'L', title: 'Label', who: 'both', appTab: 'docs',
    steps: [
      'Check the items of Article 19(1): responsible person, content, durability, precautions, batch number, function, ingredients.',
      'Content, durability, precautions and function must be in Dutch for the Dutch market.',
      'Write the ingredient list in INCI, with "Parfum" and the allergens above the threshold named individually.',
    ],
    evidence: ['Label text in English and Dutch', 'Allergen list', 'Native-speaker check of the Dutch'],
    appNote: 'The label pack (Documents tab) shows English and Dutch side by side with every Dutch string marked as unchecked.',
    refs: [
      R('Article 19(1), 19(5) and 19(6)', 'Label items, the language of items (b), (c), (d) and (f) left to the Member State, and INCI names.'),
      { source: 'warenwet', where: 'Article 3(2)', why: 'The items (b), (c), (d) and (f) and paragraphs 2 to 4 are in any case in Dutch.' },
      { source: 'nvwa', where: 'whole page', why: 'The NVWA checklist for cosmetic labels (guidance, not law).' },
      { source: 'reg1545', where: 'Annex (entries of Annex III)', why: 'Allergens named in the ingredient list above 0.001 % in leave-on products.' },
      { source: 'rules', where: 'section 16', why: 'The language rule and the ingredient list rules as read for this project.' },
    ],
  },
  {
    id: 'C', number: 'C', title: 'CPNP notification', who: 'owner', appTab: 'docs',
    steps: [
      'Before the product is placed on the market, submit the Article 13 information through the CPNP portal.',
      'Notify the original labelling and, where legible, a photograph of the packaging; update the notification when the information changes.',
    ],
    evidence: ['Responsible person and contact details', 'Frame formulation or exact concentrations', 'Ethanol percentage', 'Label and packaging images'],
    appNote: 'The CPNP data sheet (Documents tab) lists the fields to copy into the portal. Nothing is submitted by the app.',
    refs: [
      R('Article 13(1), (2) and (7)', 'What is notified, the labelling and photograph, and updates.'),
      { source: 'cpnp', where: 'whole guide', why: 'Fields of the notification and the rule for the alcohol percentage.' },
      { source: 'rules', where: 'section 12.1', why: 'The fields as read, and the caveat that the guide dates from 2017.' },
    ],
  },
  {
    id: 'M', number: 'M', title: 'Maintenance', who: 'both', appTab: 'whatif', alsoTabs: ['review'],
    steps: [
      'Keep the safety report up to date: review it when new scientific data appear, when the formula or a raw material specification changes, when the conditions of use change, or when undesirable effects show a rising trend.',
      'Keep handling undesirable effects (stage A9) and keep the file for ten years after the last batch.',
    ],
    evidence: ['Saved formula versions and the frozen review', 'Undesirable effects log'],
    appNote: 'The app saves formula versions and flags reports as outdated when inputs change. The undesirable effects log (tab 4b) counts entries per year and shows a banner when a new entry was made after the review was frozen.',
    refs: [
      R('Article 10(1)(c)', 'The report is kept up to date in view of additional relevant information.'),
      D('section 4.3.2', 'The assessment is reviewed and updated when one or more of four circumstances apply: new scientific findings, changes in the formulation or raw material specifications, changes in the conditions of use, a rising trend of undesirable effects.'),
      R('Article 11(1)', 'Keep the file for ten years after the last batch.'),
    ],
  },
];

export interface ResolvedRef {
  source: SourceId;
  /** the line the person reads: source, where, printed page and PDF page */
  text: string;
  why: string;
  url?: string;
  /** what is shown when there is no link */
  noLink?: string;
  printedPage?: number;
}

/** Turns a reference into the text, link and fallback that the guide and the documents print. */
export function resolveRef(r: RefData): ResolvedRef {
  const s = SOURCES[r.source];
  const short: Record<SourceId, string> = {
    decision: 'Decision 2013/674/EU', reg1223: 'Regulation (EC) No 1223/2009', reg1545: 'Regulation (EU) 2023/1545', nog12: 'SCCS NoG 12', cpnp: 'CPNP user guide',
    warenwet: 'Warenwetbesluit cosmetische producten 2011', nvwa: 'NVWA checklist', 'ifra-guidance': 'IFRA Guidance (51st Amendment)', 'iso-29621': 'EN ISO 29621', 'iso-17516': 'EN ISO 17516',
    'iso-22716': 'EN ISO 22716', 'ctfa-colipa': 'CTFA and COLIPA stability guideline (2004)', 'sue-guidelines': 'Commission guidelines on serious undesirable effects', rules: 'docs/rules.md',
  };
  let text = `${short[r.source]}, ${r.where}`;
  let url = s.url;
  if (r.source === 'nog12' && r.printedPage !== undefined) {
    const first = r.printedPage + NOG_PDF_OFFSET;
    const pages = r.pages ?? String(r.printedPage);
    const pdf = pages.includes(' to ') ? pages.split(' to ').map((p) => Number(p) + NOG_PDF_OFFSET).join(' to ') : String(first);
    text += `, printed p.${pages} (PDF p.${pdf})`;
    url = `${s.url}#page=${first}`;
  } else if (r.printedPage !== undefined) text += `, p.${r.pages ?? r.printedPage}`;
  const noLink = url ? undefined : s.paywalled ? 'paywalled, not read; no link' : r.source === 'rules' ? 'file in the project folder' : 'no public link recorded; reference only';
  return { source: r.source, text, why: r.why, url, noLink, printedPage: r.printedPage };
}

export const stageById = (id: string): StageData | undefined => STAGE_DATA.find((s) => s.id === id);

/**
 * The stage that a decision point of the assessor review belongs to. Decision point ids are those of review.ts.
 * Legal limit checks feed the reasoning of Part B (3.1 to 3.4), so they point to B3.
 */
export function stageOfDecision(id: string): string {
  const [kind, rest] = [id.split(':')[0], id.split(':')[1] ?? ''];
  switch (kind) {
    case 'identity': case 'constituents': case 'unchecked': case 'exception': return 'A1';
    case 'annex': case 'ifra': case 'spec': case 'limits': return 'B3';
    case 'scope': return 'B3';
    case 'exposure': return 'A6';
    case 'pod': case 'podsys': case 'matrix': return 'A8';
    case 'unavoidable': return 'A4';
    case 'justify': return rest;
    case 'reassess': return 'B3';
    case 'judgement': return ({ micro: 'A3', stability: 'A2', label: 'B2', conclusion: 'B1' } as Record<string, string>)[rest] ?? 'B3';
    default: return 'B3';
  }
}
