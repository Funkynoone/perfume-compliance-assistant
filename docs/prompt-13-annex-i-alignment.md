# Prompt 13: step-by-step CPSR workflow for the assessor, aligned with Annex I, Decision 2013/674/EU and SCCS NoG 12

Brief for Claude Code. Written 22 Oct 2026 after reading Decision 2013/674/EU in full, the SCCS Notes of Guidance 12th revision (SCCS/1647/22, corrigendum 2) in the parts that matter for a fine fragrance, and nearly all of this repository's source (engine, web app, docs, samples listing). `npm run check` was run on 22 Oct 2026 and passes (exit 0), so you start from green. Files not read in the review: `NcsPanel.tsx`, `SubstancesTab.tsx`, `AddToFormula.tsx`, `formulaEdit.ts`, `main.tsx`, `packsEmbedded.ts`, `packages/datapacks/src`, most tests, `scripts/`.

## Goal
The safety assessor opens the app and finds, in order, every stage that has to be done for the CPSR and the PIF: what to do, who does it, what evidence is needed, how far it is done, and **where the rule comes from, with a reference to look up and a link to open**. The assessor can then work through the stages one by one and every statement in a document can be traced to its source.

## Ground rules (unchanged)
- Read first: `README.md` (standing rules), `docs/rules.md` sections 6, 11, 12.3, 14, 15, `docs/plan.md`, `apps/web/src/limitations.ts`.
- The software never concludes, never signs. Every document stays DRAFT.
- No invented regulatory numbers, CAS numbers, dates, citations or URLs. Every new default, rule or reference cites document, section and PRINTED page (SCCS NoG: printed page = PDF page minus 4). Sources are already in `data-raw/`: `eurlex/dec2013-674.txt`, `sccs/nog12.txt`, `sccs/nog12.pdf`. Open the PDF page itself when a table is involved; text extraction scrambles tables.
- No LLM in the calculation path, no toxicology data shipped (licence). The app makes no network call of its own. A link the person clicks opens the source in the browser; that is not a call by the app, but say in Known limitations that links need an internet connection.
- Engine changes come with tests. Golden tests stay green unless a rule below intentionally changes one; say so in the commit.
- All new wording lives in resource files, English and Dutch where it ends up on a label. New Dutch strings are marked "to be checked".
- Old exported projects must still open (`importProject` and `loadProject` spread `emptyProject()`, so default every new field there).
- One commit per step. After each step run `npm run check`, update `CHANGELOG.md`, stop, and report what changed, what you could not verify, and any decision you need.

## Step 0: confirm the gaps (read only)
Check each gap below against the code and report where the code already does it or where this brief is wrong, before editing anything. Also read the unread files listed above.

## Step 1: the stages guide (the core of this prompt)

### 1.1 Resource file `apps/web/src/stages.ts`
One entry per stage, in this order. Fields: `id`, `number`, `title`, `who` (owner, assessor or both), `steps` (2 to 5 plain-language lines), `evidence` (documents or data needed), `appTab` (where in the app it is done), `refs` (see 1.2), and `status(project, analysis)` computed from the project data: `done`, `in progress`, `missing`, `justified as not relevant`, `needs assessor decision`. A status never concludes anything: it only says whether the record exists.

Stages:
- **S0 Preparation (owner).** Formula, identities verified from supplier documents, supplier documents requested and received (SDS, IFRA certificate, allergen declaration, CoA, composition for naturals). Tabs 1, 2, 2b.
- **A1 to A10: CPSR Part A**, with the exact Annex I Part A headings:
  1 Quantitative and qualitative composition; 2 Physical/chemical characteristics and stability; 3 Microbiological quality; 4 Impurities, traces, packaging; 5 Normal and reasonably foreseeable use; 6 Exposure to the cosmetic product; 7 Exposure to the substances; 8 Toxicological profile of the substances; 9 Undesirable effects and serious undesirable effects; 10 Information on the cosmetic product.
- **B1 to B4: CPSR Part B** (assessor only): conclusion; labelled warnings and instructions of use; reasoning; credentials and approval.
- **P PIF**: description, GMP statement and manufacturing method, proof of effect (claims), animal testing statement, 10-year retention.
- **L Label**: Article 19 items, Dutch for the items Article 19(5) and Warenwetbesluit Article 3(2) require, ingredient list, allergens.
- **C CPNP notification**: Article 13 fields.
- **M Maintenance**: reassessment triggers, undesirable-effects handling, retention.

### 1.2 Where to find it: references with links
Each reference: `source`, `where` (section, point or article, as printed), `printedPage` when the source has pages, `url`, and a short `why` (what that passage says, in one line, no quotation longer than the copyright rule allows). The UI shows: "SCCS NoG 12, section 3-5.1.2, printed p.88 to 89 (PDF p.92 to 93)" as a link that opens the source, plus the URL as visible text so it can be copied.

Links to use (verify every one by opening it; drop or fix any that does not work, and never guess a URL):
- Decision 2013/674/EU: `https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013D0674`. The page has no stable section anchors, so cite the section number (for example "section 3.3.2 (1)").
- Regulation (EC) No 1223/2009, consolidated: `https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02009R1223-20260518` (the consolidation in `docs/rules.md` 2c; re-check that it is still the newest).
- SCCS Notes of Guidance 12th revision: `https://health.ec.europa.eu/system/files/2023-12/sccs_o_273_final.pdf` with `#page=N` where N = printed page + 4. The link was confirmed to return the PDF on 22 Oct 2026; the `#page=` jump depends on the viewer, so also show the printed page.
- For IFRA, ISO standards, the CPNP user guide and the Warenwetbesluit, use the links already recorded in `docs/rules.md` (sections 12, 16) where they exist. ISO 29621, EN ISO 17516 and EN ISO 22716 are paywalled: show the reference and say "paywalled, not read", with no link unless a public catalogue page is verified.
- Where a source has no public link, show the reference only and say so.

Starting reference set (printed pages from NoG 12; Decision sections as numbered in its Annex; check each before shipping):

| Stage | References |
|---|---|
| S0 | Decision 3.1 (identification of fragrance compounds: name, code, supplier; regulated substances disclosed to the assessor) and 4.3.1 (supplier safety assessment of a confidential fragrance compound); Regulation Art. 10(1), 11; NoG 3-6.1 pp.94 to 95 (multi-constituent naturals, allergens) |
| A1 | Regulation Annex I Part A point 1; Decision 3.1 (function of each substance, no ranges without justification, indirectly added substances, specifications of well-defined substances) |
| A2 | Annex I Part A point 2; Decision 3.2.1 (raw material specifications and methods), 3.2.2 (finished product specifications with limits), 3.2.3 (stability: test description and results, evidence that the tested composition equals the marketed one, PAO and its justification); the Decision's reference list names "CTFA & COLIPA, Guidelines on Stability Testing of Cosmetic Products, March 2004"; NoG 12 has no finished-product stability section (the Decision cites para 4-3.3 of the 8th revision), do not cite NoG 12 for stability |
| A3 | Annex I Part A point 3; Decision 3.3, 3.3.1, 3.3.2 (three categories; alcohol > 20 % is low risk, no challenge test and no finished-product tests, scientific justification required); NoG 12 Appendix 9, pp.148 to 150 (alcohol content > 20 %, end product testing not necessary, ISO 29621; limits table A.9 p.149; GMP p.150) |
| A4 | Annex I Part A point 4; Decision 3.4.1 (purity, impurities, traces), 3.4.2 (technical unavoidability of traces of prohibited substances; Regulation Art. 17), 3.4.3 (packaging: Regulation (EC) No 1935/2004 may help); IFRA Guidance 1.4 p.13 for prohibitions and traces (`docs/rules.md` 12.6) |
| A5 | Annex I Part A point 5; Decision 3.5 (normal and foreseeable use, misuse, packaging artwork, link to warnings) |
| A6 | Annex I Part A point 6; Decision 3.6 (list of parameters); NoG 12 Tables 3A p.27, 3B p.28, 4 p.29 (no fine fragrance row in 3A and 3B; Table 4 gives area and frequency for eau de toilette and perfume spray), 3-3.4.2.3 p.30 (inhalation parameters for sprays) |
| A7 | Annex I Part A point 7; Decision 3.7; NoG 12 3-3.5.4 pp.42 to 44 (SED equations 4 and 5; inhalation equations 6 to 9) |
| A8 | Annex I Part A point 8; Decision 3.8.1 to 3.8.7 (12 endpoints, absorption, MoS, sources), 3.8.4 (MoS at least 100); NoG 12 3-5.1 pp.87 to 89 (PoD, PoDsys, factors, MoS 100), TTC 3-5.2 pp.91 to 93 |
| A9 | Annex I Part A point 9; Decision 3.9; Regulation Art. 23 (serious undesirable effects); the Commission "SUE reporting guidelines" named in the Decision |
| A10 | Annex I Part A point 10; Decision 3.10 |
| B1 to B4 | Annex I Part B; Decision 4.1 (safe, safe with restrictions, not safe), 4.2 (warnings, Annexes III to VI), 4.3 to 4.3.2 (reasoning, re-assessment triggers), 4.4 (credentials, proof of qualification); Regulation Art. 10(2) |
| P | Regulation Art. 11(2) (a) to (e), Art. 8 (GMP); `docs/rules.md` 12.2 |
| L | Regulation Art. 19(1), 19(5), 19(6); Warenwetbesluit cosmetische producten 2011 Art. 3(2); Regulation (EU) 2023/1545; `docs/rules.md` 16 |
| C | Regulation Art. 13; CPNP user guide (2017), `docs/rules.md` 12.1 |
| M | Regulation Art. 10(1)(c); Decision 4.3.2 (four triggers: new scientific data, formula or specification changes, changed conditions of use, rising trend of undesirable effects); Art. 11(1) (retain 10 years) |

### 1.3 Where it appears
1. A new first tab "0 Stages": the list above as a checklist, each stage expandable to steps, evidence, status, an "Open in the app" button that switches to the right tab, and its references as links. A progress line at the top ("12 of 20 stages have a record, 3 need the assessor").
2. Every Part A and Part B heading in the Word and PDF documents gets a short "Where to find the rule" line with the references of its stage (add a `refs` block type to `report.ts`, `writers.ts` for Word hyperlinks and HTML). The URL is printed as text too, so it survives printing.
3. A ninth document, "Stages checklist", generated like the others (status table first, DRAFT header): the assessor's roadmap with status, evidence and references. Add it to `buildAll`.
4. The Assessor review tab gets a link from each decision point to its stage.
5. Tests: every stage has at least one reference; every `url` is https and well formed; every NoG reference has a printed page and its link ends in `#page=` printed+4; every Part A section of the document has a stage; statuses are computed (a project with no data shows `missing`, not `done`). Add `npm run links:check` (development only, not shipped) that requests each URL and reports failures; EUR-Lex blocks scripted fetches (`docs/rules.md` section 2 gives the workaround), so list those for a manual check.

## Step 2: margin of safety corrections (engine)
Source: SCCS NoG 12 sections 3-5.1 to 3-5.1.3 (printed pp.87 to 89) and 3-3.5.4 (pp.42 to 44).

Gap: `mosTable` in `packages/engine/src/tox.ts` computes `MoS = pod.value / SED` and ignores the study route, the oral absorption, the PoD type and the study duration. `ToxEntry.route` is an optional free-text field that nothing reads.

1. `ToxEntry` gets: `studyRoute` (oral, dermal, inhalation; required), `oralAbsorption` (optional, with source; default 0.5), `studyDuration` (90-day, 28-day, chronic, reproductive/developmental, other), `dosingDaysPerWeek` (default 7). Update `validateToxEntry`, `parseToxTable` (the table already has a route column) and the form in `ToxTab.tsx`.
2. PoDsys (3-5.1.2, pp.88 to 89): for an oral study with no absorption data, PoDsys = PoD x 0.5 (the NoG: "dividing with a factor 2", printed p.89); 0.1 may be used only when the assessor records evidence of poor oral bioavailability; measured oral absorption always wins. For a dermal study read the text before deciding; for an inhalation study do not compute, mark NEEDS ASSESSOR DECISION.
3. Assessment factors (3-5.1.1.4, p.88), each its own column in the MoS table with the citation and changeable only with a written justification: LOAEL used instead of NOAEL or BMDL, factor 3 by default, up to 10 case by case; a 28-day study when no 90-day study exists, factor 3 (p.88); dosing regimen correction (5 of 7 days gives 5/7). BMDL is preferred (3-5.1.1.1).
4. `MoS = PoDsys(adjusted) / SED`; target stays 100 (3-5.1.3, p.89). Part A section 7 and Part B 3.4 print the chain: PoD, route, absorption, each factor, PoDsys, SED, MoS. Decision points `pod:<cas>` in `review.ts` use the same chain text.
5. Dermal SED: keep the percentage method (equation 5, p.43) and add equation 4 (p.42): `SED = DAa x 10^-3 x SSA x fappl / bw`, with DAa in ug/cm2 from an in-use dermal absorption study; SSA and frequency from Table 4 (eau de toilette spray 200 cm2, perfume spray 100 cm2, once a day, as printed; keep the existing warning that the printed body area looks inconsistent). The 50 % dermal default stays only for the percentage method (3-3.5.2, p.35).
6. Inhalation (3-3.5.4.1, p.44; Appendix 11): a pump spray has an inhalation route. Do not implement the 2-box model. Add an explicit row "Inhalation (spray): NOT ASSESSED" to Part A sections 6 and 7 and to Part B, with equations (6) to (9) cited and an optional per-substance field for an SEDinh with its citation. Without it the item stays in the unresolved list. Note the NoG's oral-to-inhalation default factor of 29 (p.89).
7. Optional, default off, assessor-chosen: the dermal fraction for ethanol-based sprays (23.5 %, Table 3A footnote 3, p.27, Steiling et al. 2012) as an explicit exposure factor with its citation, shown next to the 50 % default.
8. Tests: oral NOAEL 10 mg/kg bw/d with SED 0.05 gives MoS 100, not 200; LOAEL with factor 3; 28-day with factor 3; 5/7 regimen; measured oral absorption overrides; inhalation PoD gives NEEDS ASSESSOR DECISION; old projects load with route "oral" flagged "route not confirmed" and the MoS shown as provisional.

## Step 3: Part A, turn the empty boxes into structured records
Source: Decision 2013/674/EU sections 3.1 to 3.10, and its rule that every missing item needs a justification in Part A that the assessor repeats and validates in Part B (Annex, section 3 and 4.3).

Sections 2, 3, 4, 5, 8, 9, 10 of `docCpsrA` are `fill` boxes and `judgement:micro` and `judgement:stability` in `review.ts` are static placeholders. The software still does not assess them; it captures evidence and drafts text for the assessor. Put the new data in a new tab "Finished product" (update `TABS`, `onTabKey`, the README and tests), with:

1. Composition of the finished product (3.1): rows for denatured ethanol, water and any other ingredient, each with function and % w/w, checked against the concentrate share (warn if the sum is not 100 %); ethanol % w/w is stored and reused by the CPNP sheet (`reportExtra.ts`, Rule 1). Add "function" per formula material to the section 1 table.
2. Raw material specifications (3.1, 3.2.1): purity, main impurities, reference method, certificate reference, on `MaterialRecord`. Add the document kinds "Supplier safety assessment of a fragrance compound" (Decision 4.3.1) and "Packaging declaration" to `DocKind`, `DOC_LABEL`, `requiredDocs` and the request text in `supplier.ts` where relevant (CoA already exists).
3. Finished product specification (3.2.2): parameter, limit, reference method, result, date (appearance, colour, odour, density, clarity, flash point, ethanol %).
4. Stability study record (3.2.3): conditions, duration, checkpoints, container (inert and final pack), results per checkpoint, and the formula version number and the version hash (`FormulaVersion.hash`) the sample was made from. Banner when the current formula differs from the tested one. Decision field for date of minimum durability or PAO as Article 19(1)(c) is read in `docs/rules.md` 12.4, with justification. The assessor sets the protocol.
5. Microbiological rationale (3.3): choose the Decision category. If ethanol is above 20 % w/w draft the justification citing Decision 3.3.2(1) and NoG Appendix 9 p.148, plus the raw-material note of 3.3.1; do not quote or paraphrase ISO 29621. If ethanol is 20 % or lower show "challenge test and finished-product tests needed" and fields for results against the limits in NoG Table A.9 (p.149). Add the GMP reference (EN ISO 22716, no content of the standard). Mark it "assessor validates in Part B".
6. Packaging (3.4.3): per component (bottle, pump, cap, gasket): material, supplier, declaration attached, migration or interaction evidence, light protection.
7. Impurities and traces (3.4.1 and 3.4.2): link per-material impurities from item 2; when an IFRA prohibition or an Annex II presence is "justified by assessor", require evidence of technical unavoidability and the ALARA statement, shown in Part A section 4.
8. Use and misuse (3.5): intended use, reasonably foreseeable use, misuse (ingestion, eyes, children, ignition), packaging artwork or photo (see the attachment note below), each linked to a warning in Part B. Exposure parameters of 3.6 as a table.
9. Toxicological profile matrix (3.8.2): per substance by the 12 endpoints of the Decision. Each cell: data with source; not relevant with a mandatory justification; addressed by an IFRA Standard (only the assessor chooses it, with a link to the certificate); or missing. Compile into Part A section 8. Ship no toxicity data.
10. Undesirable effects log (3.9): date, description, batch, causality (very likely, likely, not clearly attributable, unlikely), serious yes or no, notified to the authority (date, attachment). Part A section 9 shows counts per year and the first sale date.
11. Section 10 (3.10): animal testing statement (Article 11(2)(e)), references to supplier fragrance safety assessments, other relevant information.
12. Section status: every Part A section 1 to 10 is "Provided", "Not relevant, justified" or "Missing" (this drives the stage status of Step 1). Missing items enter the unresolved list. Each justification is copied into Part B reasoning with an "assessor validates" checkbox that reuses the decision points of `review.ts`.

Design points to settle and document:
- `inputHash` (`report.ts`) hashes every `Project` field except review, assessor name, snapshot, versions, current version and archive, so each new field makes issued reports "outdated" when it changes. Decide per field: product data that affects a conclusion (composition, specifications, stability results, packaging, tox matrix) should be hashed; the undesirable-effects log and free notes should not, but must still reach the assessor (show a banner "new undesirable effect since the review"). Add a test for each.
- Attachments (packaging declarations, stability photos, artwork) live only in the browser and are not in the project export (`store.ts`, `docs/rules.md` 15.4 item 7). Either include attachments in the export in this prompt or show the same warning next to every new attachment field.
- The `Block` type in `report.ts` has no image: a packaging photo is referenced by file name in the document, not embedded.

## Step 4: Part B alignment
Source: Decision 2013/674/EU section 4.
- Conclusion options worded as in 4.1: safe, safe with restrictions, not safe; add the legal-framework line (Regulation (EC) No 1223/2009). Left blank, as now.
- Reasoning follows 4.3.1 (hazard characterisation, local and systemic exposure, risk assessment) and 4.3.2 (summary of the substances; product-level assessment: interactions, combination effects, packaging; other factors: stability, microbiology, packaging, labelling). For a confidential fragrance compound add a line for the supplier's safety assessment (4.3.1).
- Re-assessment triggers (4.3.2): legal changes, new toxicology, formula or specification changes, changed conditions of use, rising trend of undesirable effects. Tie the first three to the existing outdated flags; add the last two as fields.
- Credentials (4.4): name, address, date, signature, "proof of qualification attached" (diploma; proof of equivalence for a third-country diploma). Keep the fields empty.

## Step 5: housekeeping
- `docs/rules.md` new section 19 recording sources, printed pages, decisions and what was not read, and the link list with the date each link was checked. Add the assessor questions: PoDsys and factor handling, the microbiological rationale text, minimum durability versus PAO, whether a dermal SED from ug/cm2 will be used, the inhalation route for a pump spray, which endpoints are addressed by IFRA Standards.
- `limitations.ts`, README "Known limitations" and `docs/plan.md`: replace "stability, microbiology and packaging are not assessed" with what is now recorded and drafted; keep what is still not assessed (inhalation modelling, CMR and CLP check, aggregate exposure, endocrine activity, QRA2); add "links need an internet connection".
- Add `docs/assessor-review-session.md` questions for the new stages and re-generate `docs/samples` (`npm run docs:samples`).
- Do not start any other numbered prompt.
