export interface FormulaLine {
  name: string;
  dilution: number; // fraction in (0,1]
  weight: number; // grams as weighed
  warnings: string[];
}

export interface Constituent {
  cas: string;
  name?: string;
  fraction: number; // 0..1 of the material's pure content: the TYPICAL value
  /** range from the certificate, as fractions. Limit checks and worst cases use max; the label list uses the typical value. */
  min?: number;
  max?: number;
  source: 'supplier' | 'assumed-pure' | 'estimated' | 'ifra-annex-typical';
}

export interface MaterialInfo {
  name: string;
  /** extra substances this material counts as (a Schiff base counts as its restricted aldehyde) */
  alsoContributes?: { cas: string; fraction: number }[];
  cas?: string; // single material
  /** true only when the identity was read from a supplier document; anything else is reported as unverified */
  casVerified?: boolean;
  constituents?: Constituent[]; // naturals / mixtures
}

export type MaterialLibrary = Record<string, MaterialInfo>;

export type IfraKind = 'Prohibition' | 'Restriction' | 'Specification';

export interface IfraStandard {
  id: string;
  title: string;
  /** A standard can combine kinds (e.g. RESTRICTION_SPECIFICATION). */
  kinds: IfraKind[];
  cas: string[]; // all CAS covered (group standards: all members)
  /** names and commercial names listed by IFRA for this standard */
  synonyms?: string[];
  cat4Limit?: number; // fraction of finished product
  group: boolean;
  /** Set when the Category 4 cell is not a plain number; the assessor must read the standard. */
  review?: string;
  provenance: string;
}
export interface DataPack<T> { id: string; version: string; records: T[]; }

export interface ExposureProfile {
  dailyAmountG: number;
  retention: number;
  absorption: number;
  bodyWeightKg: number;
  targetMos: number;
}

export type EuAnnexId = 'II' | 'III' | 'IV' | 'V' | 'VI';

/** One entry of Annexes II to VI of Regulation (EC) No 1223/2009, as printed in the consolidated text. */
export interface EuAnnexEntry {
  annex: EuAnnexId;
  ref: string; // reference number, may carry a letter (2a)
  refNumber: number;
  /** entry kept in the table with empty columns */
  blank: boolean;
  names: string[]; // chemical name / INN
  inci: string[]; // Name of Common Ingredients Glossary (Annex IV: colour index number or glossary name)
  cas: string[];
  ec: string[];
  casInvalid: string[];
  colourIndex?: string;
  colour?: string;
  productTypes: string[]; // lines of the product type, body parts column
  maxConcentrations: string[]; // lines of the maximum concentration column
  other: string[];
  wording: string[]; // wording of conditions of use and warnings
  provenance: string;
}
