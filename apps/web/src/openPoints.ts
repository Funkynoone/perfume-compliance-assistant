/**
 * Points that stay open until a person settles them, whatever the formula. Shown in the unresolved list of every document.
 * Wording lives here, not in the code that builds the documents. Each entry points to docs/rules.md.
 */
export const OPEN_POINTS: string[] = [
  'OPEN POINT, CMR: substances classified CMR 1A or 1B (CLP Annex VI, Part 3) are not checked by the software (docs/rules.md section 12.1).',
  'OPEN POINT, rounding: the IFRA Guidance gives no rounding rule for compliance checks, so exact values are compared (docs/rules.md section 12.6).',
  'OPEN POINT, ranges: worst case at the maximum, typical value for the label list, midpoint as the typical value of a range: the assessor confirms or changes this (docs/rules.md section 14).',
  'OPEN POINT, GMP: the content of EN ISO 22716 was not read (paywalled) and its listing as a harmonised standard rests on a secondary source (docs/rules.md section 12.2).',
  'OPEN POINT, language: the Dutch strings next to the English are all marked to be checked by a native speaker and the NVWA position; own translations are not official, and whether English may be added next to the Dutch is not confirmed (docs/rules.md section 16).',
  'OPEN POINT, CPNP: the field list follows the 2017 Commission user guide; the current portal screens were not checked (docs/rules.md section 12.1).',
];
