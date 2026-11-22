# Review session with the safety assessor: 30-minute script

Purpose: find out what the assessor needs to be able to sign, using the golden example formula. This is a test of the documents, not of the assessor.

Before the session (owner, 10 minutes)
- Unzip the Windows package. Start `Start.bat`. In the app, tab 1 Formula, choose "Load example formula".
- Tab 5 Documents: download the Word file for CPSR Part B, CPSR Part A, the label pack and the review record. Or open the ready-made copies in `docs/samples/` (generated from the same formula; regenerate with `npm run docs:samples`).
- Print the question list (section "Questions") and the issue log (`docs/assessor-feedback-issues.csv`).
- Tell the assessor in advance: nothing here is signed, every document says DRAFT, and every number marked unverified or provisional is meant to be challenged.

Ground rules to say out loud
- The software never concludes. If a sentence reads as a conclusion, that is a defect: say so.
- Anything marked UNRESOLVED or OPEN POINT is a question for her, not a gap to hide.
- Interrupt at any time. One point per issue.

## Timeline

| Minutes | She opens | What she checks | Ask |
|---|---|---|---|
| 0 to 3 | Nothing yet | Explain the tool: formula in, checks against IFRA 51, EU Annexes II to VI and the 2023/1545 allergens, drafts out. She is the only person who concludes. | Q1 |
| 3 to 8 | CPSR Part B (Word) | Page 1: status table, the unresolved list, the contents list. Are the headings the Annex I Part B wording? Are the conclusion and identity fields really empty and usable (name, qualification, institution, address, date, signature)? | Q2, Q3 |
| 8 to 14 | Part B section 3, then tab 3 Results | The isoeugenol finding: 0.0604 % against the Annex III entry 73 cap of 0.02 %, while IFRA Category 4 (0.11 %) passes. Does the table give her what she needs to say "fail" or "decision"? Is "PASS (identified part only: a minimum)" clear enough? | Q4, Q5 |
| 14 to 19 | Part A section 1, then tab 2 Material library, one natural (Litsea cubeba) | The composition coverage table. Paste a supplier-style table into the natural (name, CAS, range). Watch the worst case (maximum) and typical columns. Does the 90 % coverage threshold make sense? | Q6, Q7, Q8 |
| 19 to 23 | Tab 4 Tox and MoS | The exposure source list and the empty daily amount. The point-of-departure entry form and the TTC option. | Q9, Q10 |
| 19 to 23 (second part) | Tab 4b Finished product, Part A sections 1 to 5, 8 to 10 | The section status (provided, not relevant with a justification, missing), the stability study and the formula version it is linked to, the microbiological category and the draft justification, the profile matrix, the log of undesirable effects. | Q16 to Q21 |
| 23 to 27 | Label pack, PIF index, CPNP sheet | The Article 19 checklist, the allergen list (typical against worst case), the language note, the GMP and animal testing templates, the CPNP fields. | Q11, Q12, Q13 |
| 27 to 30 | Tab 6 Assessor review | The ready gate, the exception box, the decision points. Close: what would stop her signing today? | Q14, Q15 |

## Questions

1. Which documents does she normally hand to a client, and in which format (Word, PDF)? What does she change first?
2. Part B: does she use the Annex I headings as they are, or her own template? What must be on the signature page?
3. Does she want the unresolved list at the top of every document, or only in Part B?
4. Is an Annex III cap compared against the product or against the leave-on category it applies to? Which product type column does she read for a fine fragrance?
5. For a result that rests on a minimum (unidentified materials), does she accept "PASS (identified part only)" or does she want no status at all?
6. Ranges: worst case at the maximum, typical value for the label list. Does she agree? Is the midpoint a fair typical value for a range, and half of the maximum for "< x"?
7. Is 90 % of the weight a sensible threshold for accepting a natural's composition? What does she use?
8. Does she accept constituents from the supplier SDS section 3 (hazardous ingredients only) as a basis, or only a full analysis?
9. Daily amount for a fine fragrance: which source and value does she use? The tool has no default on purpose.
10. Points of departure: which sources does she trust first (RIFM, SCCS, ECHA)? Does she accept TTC for screening, and for which substances?
11. Label language: the drafts show English and Dutch side by side and mark every Dutch string as unchecked. Does she agree that content, durability, precautions and function must be in Dutch (Warenwetbesluit Article 3(2))? Who checks the own translations? Does she know the NVWA position on English next to Dutch?
12. GMP statement: what exactly does she want in the PIF (reference to EN ISO 22716, certificate, site description)?
13. CMR substances (CLP Annex VI Part 3): how does she check them for a perfume today?
14. A material with an unverified CAS (no SDS yet): when does she accept an exception, and what must the exception text say?
15. What would make her sign this report, and what is still missing?
16. Margin of safety: an oral point of departure is halved (50 % default oral absorption) before it is compared with the SED. Does she agree, and how does she treat the factors for a LOAEL, a 28-day study and a dosing regimen? How does she convert a dermal-study point of departure to an internal dose (the Notes of Guidance are silent, pp.88 to 89 and 67)? The tool gives no number until she enters the internal dose.
17. Dermal exposure: would she use a measured dermal absorption in ug/cm2 (equation 4), or the percentage method? Does she accept the 23.5 % dermal fraction of an ethanol-based spray, or none?
18. Inhalation: how does she treat the inhalation route for a pump spray? The tool states NOT ASSESSED and accepts her own SEDinh.
19. Microbiology: does she accept the draft justification for a product above 20 % ethanol, in what words, and what does she add about the raw materials?
20. Durability: date of minimum durability or period after opening for a fine fragrance in a glass bottle with a pump, with what justification? What stability protocol (conditions, duration, checkpoints) does she set?
21. Toxicological profile: which endpoints does she regard as not relevant for a leave-on fine fragrance, and which does she consider addressed by an IFRA Standard (with which certificate)? Does she accept the Part A justifications as written when she repeats them in Part B?

## Recording feedback as issues

- One row per point in `docs/assessor-feedback-issues.csv`, filled in during the session by the owner while she talks. Do not paraphrase away her words: put what she said in the "Her words" column.
- Columns: ID, Document, Section or page, Her words, Type (wrong, missing, unclear, too certain, layout, question), Severity (blocks signing, should fix, nice to have), Source she cites, Proposed change, Owner decision, Status.
- "Blocks signing" means she would not sign with it as it is.
- Anything about a number or a rule: record the source she cites. If she cites none, mark "no source" and keep it open, do not change a regulatory value from memory.
- Within a day: sort by severity, turn each "blocks signing" and "should fix" row into one task, reply to her with the list, and add the unanswered questions to `docs/rules.md` as UNRESOLVED.
- Keep the project export file (`Export project`) from the session, so any finding can be reproduced.
