/**
 * What the app does not check or cannot do. Shown on the "Known limitations" page and summarised in the README.
 * Each item names the section of docs/rules.md that holds the detail, where there is one; a test keeps those references valid.
 */
export interface Limitation { text: string; ref?: string }
export interface LimitationGroup { title: string; items: Limitation[] }

export const LIMITATIONS: LimitationGroup[] = [
  {
    title: 'Never concluded by the software',
    items: [
      { text: 'The app never writes an assessment conclusion, never signs, and never certifies. Every document is a DRAFT for a qualified safety assessor. The IFRA summary is an internal check, not an IFRA certificate.' },
      { text: 'A result built on unidentified, unverified or incomplete materials is a minimum. The documents say so beside every PASS.', ref: '14' },
    ],
  },
  {
    title: 'Legal checks that are missing or partial',
    items: [
      { text: 'Substances classified CMR 1A or 1B (CLP Annex VI, Part 3), and other CLP hazard classes, are not checked.', ref: '12.1' },
      { text: 'Only Annexes II to VI of Regulation (EC) No 1223/2009 and the Annex III allergen list are checked. Restrictions in other law (REACH, SVHC, biocides, national rules) are not.' },
      { text: 'Annex entries are matched by CAS number, then EC number, then exact name, never by similar names. A substance with no CAS and no exact name match is not found.', ref: '3' },
      { text: 'Annex III scope and conditions are read from the printed text for a leave-on, non-oral fine fragrance. Where that cannot be applied automatically the row says "needs assessor decision".' },
      { text: 'Only IFRA Category 4 (fine fragrance) of the 51st Amendment is used. IFRA specifications (purity) need the supplier certificate and are not verified. There is no IFRA rounding rule, so exact values are compared.', ref: '12.6' },
      { text: 'No RIFM safety assessment text is included (licence). Points of departure are entered by the assessor from the original sources.', ref: '6' },
    ],
  },
  {
    title: 'Identity and composition',
    items: [
      { text: 'Names are matched to CAS numbers from a dictionary built from official lists and PubChem. A CAS counts as verified only when recorded from a supplier document with its date; everything else is shown as unverified.', ref: '13' },
      { text: 'A single material is taken as 100 % of its CAS. Purity is stored but not applied.' },
      { text: 'The library shows only the materials of the current formula. A line shares an entry with another only when its normalised name or alias is the same (and its supplier does not conflict); two entries with the same CAS stay separate and each shows a note. Entries the formula does not use are in a hidden archive and come back when a line matches by name or alias.', ref: '17' },
      { text: 'Naturals, mixtures and bases need a supplier composition. IFRA typical levels cover only IFRA-restricted constituents and are never a composition. A composition below the coverage threshold (default 90 % of the weight) cannot be accepted.', ref: '14' },
      { text: 'The rules for ranges (worst case at the maximum, typical value for the label list, midpoint of a range) are the owner\'s choice and still await the assessor.', ref: '14' },
    ],
  },
  {
    title: 'Toxicology and exposure',
    items: [
      { text: 'No points of departure ship with the app. A margin of safety is calculated only when the assessor enters a value with its source and a daily amount of use.', ref: '11' },
      { text: 'There is no default daily amount for a fine fragrance: the SCCS tables have none. Only a cited analogy can be picked, and it is labelled as one.', ref: '11' },
      { text: 'TTC is a screening option, never a pass. ToxValDB is not used.', ref: '11' },
      { text: 'Only an oral point of departure gives a margin of safety, converted with the default 50 % oral absorption unless the assessor records another value. A dermal or inhalation study gets no number until the assessor enters the internal dose: the guidance does not say how to convert it. Inhalation exposure is not calculated.', ref: '19' },
      { text: 'Inhalation exposure (a spray is also inhaled) is not modelled; the documents say NOT ASSESSED. Local effects, quantitative risk assessment of skin sensitisation (QRA2), aggregate exposure and endocrine activity are not calculated.', ref: '19' },
    ],
  },
  {
    title: 'Not covered at all',
    items: [
      { text: 'Stability, microbiological quality, packaging compatibility and safety in use are recorded in tab 4b but never assessed: the software only says whether the records exist (PROVIDED, NOT RELEVANT with a justification, or MISSING), never whether they are adequate. The assessor validates every item in Part B.', ref: '19' },
      { text: 'Packaging declarations, artwork and notification forms are stored in this browser only, are not in the project file, and are referred to by file name in the documents (they are not embedded).', ref: '15' },
      { text: 'Manufacturing description and GMP: the content of EN ISO 22716 was not read, and its listing as a harmonised standard rests on a secondary source.', ref: '12.2' },
      { text: 'The CPNP data sheet follows the 2017 Commission user guide. The current portal screens were not checked.', ref: '12.1' },
      { text: 'The label pack and Part B show English and Dutch side by side, but every Dutch string is marked to be checked by a native speaker and the NVWA position. Only extracts of official EU texts are official; the rest are own translations. The NVWA position on adding English next to Dutch was not found.', ref: '16' },
    ],
  },
  {
    title: 'Data and technology',
    items: [
      { text: 'Data packs are fixed at build time: IFRA 51st Amendment, EU Annexes consolidated 2026-05-18, Annex III allergens as amended by 2023/1545. The 52nd Amendment is expected in early 2027; swap it in with the Data packs tab dry run and the importer. Nothing updates itself.' },
      { text: 'All data stays in this browser on this device. Clearing browser data deletes it unless a project file was exported or saved to a folder. Supplier attachments are stored in the browser and are not in the project file: keep the originals.' },
      { text: 'Links in the stages guide and in the documents open the source in your browser and need an internet connection. The app itself makes no network request. A jump to a page of the SCCS PDF depends on your PDF viewer, so the printed page is always shown. EUR-Lex links cannot be checked by script; they were opened by hand on 22 October 2026.' },
      { text: 'One user, no accounts, no audit trail beyond formula versions and the review record.' },
      { text: 'Tested in Chrome and Edge 155 on Windows 11, from the file and from the local server. Other browsers and systems are untested.' },
      { text: 'Word files were generated and read as XML; they were not opened in Word in the last pass. PDF output is the browser print dialog.' },
    ],
  },
];
