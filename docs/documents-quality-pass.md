# Documents quality pass (Prompt 9, 18 Oct 2026)

All eight documents were generated for the golden formula (51 lines, nothing confirmed or verified, no tox data, no exposure value) and read as an assessor would. There are eight, not seven: CPSR Part A, CPSR Part B, IFRA summary, allergen and label pack, PIF index, CPNP data sheet, supplier tracker, assessor review record. Samples are in `docs/samples/` (`npm run docs:samples` regenerates them).

## What was wrong, and what changed

| # | Finding | Change |
|---|---|---|
| 1 | The top of every document was an unordered wall of five overlapping warnings ("PROVISIONAL", "CAS UNVERIFIED", "NOT CHECKED", "CONSTITUENTS UNKNOWN", "COMPOSITION NOT ACCEPTED: see above"). One of them pointed at nothing. | One numbered "Unresolved items" list at the top of every document, deduplicated, with counts and names, then the six standing OPEN POINTS from `docs/rules.md` (resource file `apps/web/src/openPoints.ts`). |
| 2 | No document stated formula version, data pack versions and date together before the body. They were only in a small-print footer. | A status table first in every document: DRAFT status, document, fragrance, formula version, IFRA, allergen and EU Annex pack versions with their short hashes, generation date, input hash. |
| 3 | A "PASS" in the IFRA, Annex and margin of safety tables looked final although 8 formula lines were unidentified and 6 naturals had no composition. | While the formula is incomplete every PASS reads "PASS (identified part only: a minimum)". |
| 4 | Part B had one free box for "name, qualification, address" and one for "date and signature". | A table of empty fields: name, qualification (Article 10 diploma), institution, address, date, signature. The conclusion stays an empty box. Nothing is pre-filled. |
| 5 | Margin of safety tables said "Level in product" although the figure is now the worst case. | Headers say "(worst case)"; the IFRA and Annex tables show worst case and typical side by side. |
| 6 | Annex substance names carried the printed trailing semicolon ("Alpha-Damascone;"). | Trailing separators are removed when the check result is built. The data pack is unchanged. |
| 7 | The review record said "This review belongs to Formula version: not saved yet". | "Formula version ...: this review belongs to that version." |
| 8 | Word and PDF looked different, had no contents list and no page numbers, and styling was hard-coded. | One template for both: headings, contents list (a field in Word, linked list in HTML and PDF), "Page X of Y", repeated table headers, rows that do not split across pages. Settings in `config/doc-template.json`. |

## What the assessor can change

`config/doc-template.json`, loaded in the Documents tab (also shipped in the Windows package as `doc-template.json`):
body and heading font, body and table size, heading and accent colour, an organisation line in the header, an extra footer line, a PNG or JPEG logo, contents list on or off, page numbers on or off, A4 or Letter, margins. Invalid values are refused one by one and the default is kept.
Not changeable on purpose: the DRAFT mark, formula version, data pack versions and date.

## Limits that remain (not fixed)

- The Word contents list is a field: Word asks to update it when the file opens, or right-click and Update field. Until then it is empty. The PDF contents list has no page numbers (browsers do not compute them).
- Page numbers in the PDF come from the browser print engine (margin boxes). Current Chrome and Edge show them; older browsers do not.
- Fonts are not embedded in Word files: a font the assessor does not have installed is replaced by Word.
- Documents were checked in the HTML rendering and by reading the Word XML; the Word files were not opened in Word in this pass, and the PDF output was not printed.
- The section texts that rest on open regulatory points (GMP content, Dutch wording, CPNP screens, rounding) are marked OPEN POINT, not resolved.
- Sections that need evidence the software cannot have (stability, microbiology, packaging, toxicological profile) remain empty FILL IN boxes by design.
