# Plan and status (19 October 2026)

The original build plan was given in chat and never saved as a file; this file replaces it as the working plan. Detail and sources are in `docs/rules.md`.

## Goal
Help the owner (hobbyist perfumer, Netherlands, Responsible Person) prepare the safety paperwork for a fine fragrance. A qualified safety assessor concludes and signs. The software drafts, checks and tracks. It never concludes.

## Phases and status

| Phase | Content | Status |
|---|---|---|
| 0 | Verify sources, write rules and coverage report | Done |
| 1 | Engine, IFRA importer, Annex III isoeugenol check | Done |
| Prompt 1 | Full Annexes II to VI importer and check | Done |
| (unnumbered) | Material library with constituents and supplier document tracking | Done |
| 2 | Web app: formula paste, matching, results | Done |
| 3 | Tox library by CAS, exposure settings with sources, margin of safety | Done (no data shipped, by design) |
| 4 | CPSR Part A and B drafts, IFRA summary, allergen and label pack, PIF index, CPNP sheet, supplier tracker | Done |
| 5 | Assessor review mode, sign-off record, outdated flags | Done |
| (after 5) | Data pack diff and dry run | Done |
| Prompts 11 to 12 | Library follows the formula, archive, substance browser; eight trade-name CAS numbers | Done |
| Prompt 13 | Annex I alignment: stages guide (tab 0), margin of safety per NoG 3-5.1, Part A as structured records (tab 4b), Part B per Decision section 4, housekeeping | Done, awaiting the assessor (questions 16 to 21 of the session script) |
| Prompts 0b to 10 | Auto CAS matching, full annex check, what-if and versions, Windows package, exposure sources and TTC, primary-source verification, supplier request pack and CAS verification, naturals with ranges, documents quality pass, hardening | Done, except the part of Prompt 4 listed below |

## Not done
- Not assessed by the software, by design or for lack of a method: inhalation exposure and its margin of safety, CMR and other CLP classes, aggregate exposure, endocrine activity, QRA2 for skin sensitisation, and the adequacy of any record in tab 4b (stability, microbiology, packaging, use, toxicological profile): the software only says whether records exist; the assessor judges them. Links in the stages guide and documents need an internet connection.
- Prompt 4 is done (19 Oct 2026) except human confirmation: every Dutch label string is marked "to be checked by a native speaker and the NVWA position" and none is confirmed. The NVWA position on adding English next to Dutch was not found. Dutch Annex II is left out of the Dutch pack (it prints 1598 as 1597 and 1033 differently; it has no wording column).
- Real supplier composition tables for litsea cubeba, coriander, vetiver and elemi: not available, so naturals still have no accepted composition in the example.
- Real supplier safety data sheets: none captured yet. Every CAS in the example is unverified.
- Review by the assessor: not yet held. Use `docs/assessor-review-session.md`.
- Word files not opened in Word after the last template change; PDF layout not checked in print.

## Decisions taken (owner or software rules awaiting confirmation)
1. Software never concludes; every document is DRAFT.
2. A CAS is verified only from a supplier document with a date (owner's instruction).
3. Limit checks use the maximum of each constituent range; the label list uses the typical value; a range's typical value is its midpoint; "< x" gets x/2. Awaiting the assessor (rules.md section 14).
4. A composition can be accepted only at 90 % coverage or more (project setting), never from IFRA typical levels.
5. No daily amount default for fine fragrance; only a cited analogy can fill it.
6. No rounding before comparing with a limit (the IFRA Guidance has no rule).
7. Unverified identity is a warning, and blocks "ready for assessor review" unless the assessor records an exception.
8. Supplier data pasted by the owner (Isoraldeine 95, Ambrettolide) outranks name search; it is not treated as verified until the SDS is recorded.
9. ToxValDB is not used (owner's instruction, 18 Oct 2026).
10. Dutch is required on the label for content, durability, precautions, function and paragraphs 2 to 4 of Article 19 (Warenwetbesluit cosmetische producten 2011, Article 3(2)); documents show English and Dutch side by side with every Dutch string marked as unchecked (rules.md section 16).
11. The material library shows only the current formula; unused entries go to a hidden archive and are restored when a line matches by name or alias. A shared CAS never merges entries; both show a note (rules.md section 17).

## Next
See `docs/rules.md` section 15 for the open questions and the prioritised follow-ups. Do not start a new numbered prompt until the owner asks.
