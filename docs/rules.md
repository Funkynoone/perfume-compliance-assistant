# Rules and Phase 0 findings (17 Oct 2026)

Tags: CONFIRMED (primary source read), UNRESOLVED (owner or assessor must settle), NEW (finding that changes the plan).

## 1. IFRA 51st Amendment
- CONFIRMED: the Standards Overview XLSX downloads from the cloudfront URL. 263 standards, one sheet, header on row 3, Category 4 in column "Category 4 (%)". Types in the sheet: RESTRICTION 156, PROHIBITION 68, RESTRICTION_SPECIFICATION 11, SPECIFICATION 10, PROHIBITION_SPECIFICATION 8, PROHIBITION_RESTRICTION 5, RESTRICTION_PROHIBITION 3, PROHIBITION_RESTRICTION_SPECIFICATION 2. The engine must handle combined types, not only the three in the plan.
- CONFIRMED: `scripts/check_ifra_ten.py` re-derives the ten Category 4 values of plan 4.1 from the XLSX and all match (isoeugenol 0.11, coumarin 1.5, geraniol 4.7 [Amd 51], citral 0.6, hexyl salicylate 6.5, helional 2.6, cashmeran 3.8, OTNE 20, rose ketones 0.043, methyl ionones 30).
- CONFIRMED: the XLSX holds the full CAS list per standard (rose ketones 16 CAS, methyl ionones 7, OTNE 4, isoeugenol 97-54-1 and 5932-68-3). The golden test uses partial lists; the importer must use the full lists, which changes group totals.
- CONFIRMED (closes a plan gap): raspberry ketone is IFRA_STD_217, CAS 5471-51-2, Category 4 limit 1 %. Confirm the CAS on the supplier SDS.
- CONFIRMED: linalool (IFRA_STD_187) and nootkatone (IFRA_STD_185) are SPECIFICATION with no Category 4 limit.
- CONFIRMED: of 35 fixture CAS looked up, only isoeugenol, raspberry ketone, linalool and nootkatone hit an IFRA standard. This agrees with the plan's "not in index" list. The CAS values are from memory [U].
- CONFIRMED (Guidance, section 1.4): limits are weight/weight %; restrictions apply whether the substance is added directly or indirectly, so presence in natural complex substances must be counted. Without own or supplier analytical data, the IFRA Annex on contributions from other sources gives typical natural levels; measured data override it. NCS missing from that annex have no typical composition, so rely on supplier data.
- UNRESOLVED: compliance rounding. The Guidance mentions rounding only for NESIL (two significant figures, rounded down) and AEL, not for comparing a level with a limit. Engine default: no rounding, exact comparison, utilisation shown to one decimal. Assessor to confirm.
- UNRESOLVED: reuse terms for the XLSX. It carries only a disclaimer that the individual standards prevail. Keep it out of git (`data-raw/` is ignored); ship the importer and file hashes only.
- RESOLVED later: the Annex on contributions from other sources is downloaded and imported (section 12.6).
- Not re-verified: 52nd Amendment dates.

## 2. Regulation (EU) 2023/1545 (fragrance allergens)
Read from the Official Journal text (OJ L 188/1, 27.7.2023), fetched via the publications.europa.eu cellar xhtml route. The EUR-Lex HTML page blocks scripted fetches.
- CONFIRMED: label threshold 0.001 % leave-on, 0.01 % rinse-off.
- CONFIRMED: entries sit in Annex III of Regulation 1223/2009. This Regulation replaces 17 entries (45, 46, 70, 73, 86, 88, 109, 114, 122, 124, 131, 133, 154, 157, 175, 196, 324) and adds 44 (328 to 371). The "81" in the plan is not derivable from this Regulation alone; it is the union with entries already in Annex III. UNRESOLVED until the consolidated Annex III is read. Do not hardcode 81.
- CONFIRMED: marked entries carry a transition: non-compliant products may be placed on the market until 31 July 2026 and made available until 31 July 2028. The dates apply only to entries with that footnote. Entry into force is the 20th day after publication. The first date has passed today (17 Oct 2026), so new products must already comply on marked entries.
- CONFIRMED: grouped entries are declared under one name (citral with geranial and neral is declared as "Citral"; limonene entries carry a peroxide value rule). The allergen check must declare by name group, not by CAS alone.
- NEW, HIGH PRIORITY: isoeugenol, Annex III entry 73. Product types (a) oral products, (b) other products; the maximum concentration column reads "(b) 0,02 %". So other products have a legal cap of 0.02 %, stricter than the IFRA 0.11 %. The golden fixture gives isoeugenol 0.0604 % of the product, above 0.02 %. Cosmetics law outranks IFRA. Confirm in the consolidated Annex III (and whether a transition applies), then add an Annex III/II/IV/V/VI check to the engine. Tell the perfumer now: the formula may not be sellable at this isoeugenol level.
- CONFIRMED (consolidated text, CELEX 02009R1223-20260518, the latest EUR-Lex consolidation I could reach; amendments after 18.05.2026 not checked): Annex III entry 73 isoeugenol reads "(b) 0,02 %" for (b) other products. No transition footnote on the entry. The golden formula (0.0604 %) FAILS this cap (utilisation 302 %).
- 6-methylcoumarin (entry 46) is capped at 0.003 % in oral products only.

- UPDATE: the "81" is now confirmed in the consolidated text: `scripts/build_allergens.py` finds 81 Annex III entries (169 CAS) carrying the 0.001 % leave-on / 0.01 % rinse-off labelling clause. 81 counts entries, and several entries are groups (citral, rose ketones, pinene, ...). The pack declares by entry.

## 2b. Fixture check against consolidated Annexes II to VI (18.05.2026)
Method: `scripts/annex_text.py` flattens the consolidated xhtml (Annex II 1945 rows, III 357 entries, IV 164, V 111, VI 61); `scripts/annex_check.py` looks up each fixture CAS (CAS from memory [U]) and natural-material names. Annexes IV, V, VI and II returned no hit for any fixture CAS or name searched. Annex III hits:

| Material | Annex III entry | Cap for fine fragrance | Fixture level | Result |
|---|---|---|---|---|
| Isoeugenol | 73 | 0.02 % (other products) | 0.0604 % | **FAIL (302 %)** |
| Damascenone (rose ketones group) | 157 | 0.02 % (other products) | 0.0034 % | pass (17 %); EU cap is stricter than IFRA 0.043 % |
| Hexyl salicylate | 380 | 2 % (hydroalcoholic fragrances); warning: not for children under 3 | 0.0335 % | pass |
| Tonalid (AHTN) | 182 | 2.5 % fine fragrance (1 % if counted as a hydroalcoholic product) | 0.0352 % | pass either way |
| Coumarin, geraniol, linalool, alpha-isomethyl ionone, linalyl acetate, geranyl acetate, DMBCA, OTNE | 77, 78, 84, 90, 337, 369, 334, 344 | label-only, no cap | | declare above 0.001 % |
| Hedione, helional, cashmeran, ambroxan, ethyl vanillin, ethyl maltol, heliotropin, neryl acetate, ethylene brassylate, melonal, dihydromyrcenol, fructone, ethyl butyrate, hexyl acetate, cis-3-hexenol, cis-3-hexenyl salicylate, gamma-undecalactone, gamma-octalactone, styralyl acetate, nootkatone, raspberry ketone, ambrettolide, florol | none | | | no Annex entry found by CAS |

Notes: raspberry ketone has an IFRA limit but no Annex III entry. Natural oils (vetiver, litsea cubeba, coriander, elemi) have no whole-oil entry; their constituents (citral in litsea cubeba, linalool in coriander) still count toward Annex III labelling and IFRA limits once the composition is known. Vertofix and cedar/juniper oils: entries 122 and 358 are label-only. Trade-name materials were not checkable (no CAS). Denatured ethanol and its denaturant not checked.
Limits for the Rose-ketone group (entry 157) are applied as a sum over the 8 CAS in that entry; whether the cap is per substance or combined needs the assessor. Seed data: `packages/datapacks/seed/annex3-cosmetics-limits.json` (curated, not a full import).

## 2c. Full import of Annexes II to VI (18 Oct 2026, supersedes the 6-entry seed in 2b)
- Source: Regulation (EC) No 1223/2009, consolidated version of 18.05.2026 (CELEX 02009R1223-20260518), fetched as xhtml from https://publications.europa.eu/resource/celex/02009R1223-20260518 (human page: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02009R1223-20260518). File sha256 b17993ae2a05... (full hash in the pack manifest `packages/datapacks/out/eu-annexes.json`). Retrieved 18 Oct 2026.
- UNVERIFIED: that 18.05.2026 is still the newest consolidation. The EUR-Lex "current version" page blocks scripted access and the Publications Office has no "latest" alias. A search on 18 Oct 2026 showed 18.05.2026 as current (an older page showed 01.05.2026). Probing later dates found nothing. Re-run `npm run data:annexes -- <YYYYMMDD>` when a newer consolidation appears.
- Isoeugenol, Annex III reference number 73, read from the consolidated cells and cross-read in Regulation (EU) 2023/1545 (OJ L 188, 27.7.2023, Annex point 1, entry 73): chemical name "Phenol, 2-methoxy-4-(1-propenyl)" (also "(E)-2-methoxy-4-(prop-1-enyl)phenol; (trans-Isoeugenol)" and "(Z)-2-methoxy-4-(prop-1-enyl)phenol; (cis-Isoeugenol)"); glossary name "Isoeugenol"; CAS 97-54-1, 5932-68-3, 5912-86-7; EC 202-590-7, 227-678-2, 227-633-7; product type "(a) Oral products", "(b) Other products"; maximum concentration "(b) 0,02 %"; labelling sentence "The presence of the substance shall be indicated in the list of ingredients referred to in Article 19(1), point (g), when its concentration exceeds: — 0,001 % in leave-on products — 0,01 % in rinse-off products."; no warning wording. Snapshot with a test: `fixtures/annex-iii-73-isoeugenol.json`. The golden formula has 0.0604 %: FAIL against 0.02 %, while IFRA Category 4 (0.11 %) passes.
- Counts (parsed, equal to an independent regex scan of the raw markup; the build fails and prints the difference otherwise): Annex II 1762 (highest reference 1767), III 379 (386), IV 154 (153, plus 126a), V 58 (61), VI 35 (34, plus 23a, 27a, 30a). Gaps in the numbering are deleted entries (II: 382, 1398, 1399, 1427, 1669; III: 17 numbers; V: 5, 8, 31, 40, 41; VI: 18, 19). 5 entries are blank in the source (III 10, 68, 104, 120; VI 1).
- Parser defects found and fixed during verification: references printed with a trailing dot ("345."), amendment markers without digits (the B marker), and rowspans in the source that run past their entry (they shifted the columns of the next entry, for example the isoeugenol labelling sentence leaked from a neighbour). The build now checks column alignment, stray markers and counts. One printed CAS fails its checksum (Annex II 1137, isobutyl nitrite, 542-56-2); it is kept as printed.
- Reading rules applied by the engine (`packages/engine/src/annex.ts`): Annex II any presence fails unless the assessor records a justification (kept visible). Annex III: a cap is applied for a leave-on, non-oral fine fragrance when its printed scope is a fragrance ("fine fragrance", "hydroalcoholic-based fragrances") or general ("other products", "all (cosmetic) products", "leave-on products"); an explicit fragrance cap takes precedence over more general lower caps (hexyl salicylate 2 % rather than 0.3 %, Tonalid 2.5 % rather than 1 % or 0.1 %), and the reason says so. Oral, rinse-off, hair, children and similar scopes are not applied. Anything else, other units or bases, purity or composition conditions, or restrictions without a cap give "needs assessor decision" with the full wording. Group entries sum all matched CAS. Annexes IV, V, VI give "not expected in a perfume, check". UNVERIFIED by a lawyer or assessor: the scope readings above and the sum for group entries; they are assumptions stated in each finding.
- Matching: CAS first (confidence 100 %), EC number second (90 %), exact normalised name last (70 %), never fuzzy. EC numbers come from supplier data (Isoraldeine 95: 204-846-3; Ambrettolide: 249-120-7) or from the lists.

## 3. CLP labelling
- Secondary sources agree: finished cosmetics for the end user are outside CLP (Art 1(5)); aerosols are the exception. A flammability precaution still falls under the Cosmetics Regulation. ADR/IATA still apply to shipping flammable liquids.
- UNRESOLVED: the primary text of Art 1(5) after Regulation 2024/2865 was not read.

## 4. Dutch label language
- Secondary sources (CMS, Biorius, bol.com) say Dutch is required for warnings, precautions and function when printed on the label; Art 19(5) of 1223/2009 leaves the language to the Member State. business.gov.nl names no language.
- Decision 6 (English only) is risky. Treat Dutch as required for precautions and function until the NVWA or the Warenwetbesluit Cosmetische producten says otherwise.

## 5. CosIng
- UNRESOLVED: no downloadable open dataset or licence found. Third-party mirrors are not allowed as a source. Next: read the CosIng legal notice and search data.europa.eu directly. The Annex II to VI check is now automated from the Regulation text (Prompt 1); CosIng INCI names are still unchecked.

## 6. Toxicology sources
- CONFIRMED: OpenFoodTox v6 is CC BY-ND 4.0. Not embedded. Coverage: 27 of 35 tested CAS present, 4 with a candidate PoD. See coverage-report.md.
- CONFIRMED (SCCS Notes of Guidance 12th rev, SCCS/1647/22 corrigendum 2, read from the PDF; printed page = PDF page minus 4): Tables 3A (p.27) and 3B (p.28) have NO fine fragrance row, so no daily amount for perfume exists in the guidance. Table 4 (p.29) lists "Fragrances: eau de toilette spray, perfume spray" with a frequency of 1/day, but the text extraction scrambled the surface areas (200, 100, total body, hands); do not use until read from the page image. Leave-on retention factor 1.00 (Table 3A). Default body weight 60 kg (p.28). Default dermal absorption 50 % when no data (section 3-3.5.2, p.35, footnote 9). A MoS below 100 calls for action (p.31, aggregate exposure text). The plan's page numbers for MoS (p.14) and 60 kg (p.29) were off by one or more; the app cites the page numbers above.
- UNRESOLVED: the daily amount of fine fragrance (assessor must supply a cited figure, for example from a Cosmetics Europe or SCCS opinion on a fragrance ingredient); ToxValDB licence and coverage; ECHA terms; SpheraCosmolife download.

## 7. CPSR, PIF, label (plan 4.3 to 4.5)
- Superseded by section 12 (Prompt 6, verified 18 Oct 2026). The business.gov.nl label list matches plan 4.5 (ingredients, responsible person, function, conditions of use and warnings, durability).

## 7b. Substance identity matching (retrieved 18 Oct 2026)
- Sources opened: IFRA 51 Standards Overview XLSX (Synonyms column, including "(commercial name)" entries); Annex III entries of the consolidated Regulation 1223/2009; PubChem PUG REST (https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/{name}/synonyms/JSON), queried by `packages/datapacks/src/resolve-aliases.ts`. The tool stores a CAS hint from memory only if PubChem lists it for the looked-up name.
- CONFIRMED from IFRA synonyms: Herbanate = IFRA_STD_219 (CAS 116044-44-1, 116126-82-0); Isoraldeine 95 is a commercial name inside IFRA_STD_063 (methyl ionone, mixed isomers, 7 CAS), so the plan's assumption "alpha-isomethyl ionone" is only one reading: the app asks the user to pick; Cashmeran = STD_028; Helional = STD_059.
- CONFIRMED by PubChem: Iso E Super is listed as a synonym on the record for CAS 54464-57-2; IFRA STD 068 (OTNE) covers 54464-57-2, 54464-59-4, 68155-66-8, 68155-67-9, so the limit applies to the whole group.
- RESOLVED from supplier data pasted by the owner (18 Oct 2026, extracts not original files): Isoraldeine 95 (Givaudan item 23009) = CAS EU 127-51-5 (alpha-isomethyl ionone, INCI ALPHA-ISOMETHYL IONONE, EC 204-846-3), CAS TSCA 1335-46-2 (the group CAS of IFRA STD 063). The IFRA limit for methyl ionones therefore applies. Ambrettolide (item 23149) = CAS EU 28645-51-4, EC 249-120-7.
- DISCREPANCY to confirm on the original SDS: PubChem lists CAS 28645-51-4 as cis-isoambrettolide, (Z)-oxacycloheptadec-10-en-2-one (CID 5355293), and uses the plain name Ambrettolide for 123-69-3 ((Z)-oxacycloheptadec-8-en-2-one). The supplier names its product Ambrettolide with CAS 28645-51-4; the app follows the supplier (status supplier-document) and does not map the name to 123-69-3. Rows live in `packages/datapacks/seed/supplier-aliases.json`.
- SUPERSEDED by section 18 (the CAS numbers came later from the owner's supplier and public pages; still unverified): Romandolide, Applelide, Clearwood, Pharaone, Ambrostar. Trade names found only by a PubChem name search (Pamplefleur, Stemone, Jasmolactone) are candidates only: the Pamplefleur hit (2-methyl-4-phenylpentanol) is doubtful.
- Bug fixed: the IFRA CAS cell can contain comments such as "(mixed isomers)"; the importer now keeps only CAS-shaped tokens.
- Natural materials and the Cassis base are matched by name only: they have no CAS in the dictionary and no constituent table is invented.

## 7c. What-if helper and versions (18 Oct 2026; arithmetic, not a regulatory rule)
- The helper solves one line at a time: the largest weight x of that line with level(x) = share x (d x f x x + O) / (D0 + k x x) at most the limit, where d is the line's dilution, f the fraction of its pure content that counts toward the limit (1 for an identified single material), O the pure grams of the substance from the other lines, D0 the denominator without this line (whole concentrate as weighed, or pure material in the stress reading) and k = 1 (as weighed) or d (pure only). Removing weight from one line also shrinks the denominator, so every other level rises slightly: the preview shows all checks before and after.
- The strictest limit wins: EU Annex III cap or IFRA Category 4, whichever allows the smaller weight; the other limits on the same line are listed. Only substances above 80 % of a limit are reported. Group limits sum all member CAS. If the other lines alone already reach the limit the row says so ("cannot fix here").
- Golden formula: isoeugenol 0.036 g to at most 0.01190 g (concentrate 8.946 g, share 15 %, EU cap 0.02 %), reduce by 67.0 %.
- Versions store normalised formula text (name, dilution as a fraction, weight). Reports issued (downloaded, printed or saved) are recorded per version and shown as outdated when the version or any input changes. A new version archives the old review and snapshot and clears only the ticks whose text changed.

## 8. Effects on the build
1. Importer: support combined standard types and the full CAS lists.
2. Add a cosmetics Annex III/II limit check, starting with isoeugenol 0.02 %. The golden test is IFRA-only; add a test flagging isoeugenol 0.0604 % against 0.02 %.
3. Do not embed OpenFoodTox; make plan 4.8 Tier B link-only.
4. Allergen check declares by group name and handles peroxide-value conditions.
5. Add Dutch label strings; revise decision 6.

## 10. Label language, Article 19 and CLP (Prompt 4, partly done on 18 Oct 2026)
- CONFIRMED, Regulation (EC) 1223/2009 Article 19(5) (consolidated 18.05.2026, English and Dutch text read): the language of the information in points (b) nominal content, (c) date of minimum durability or period after opening, (d) precautions and (f) function, and of paragraphs 2, 3 and 4, is determined by the law of the Member State where the product is made available to the end user.
- CONFIRMED, Warenwetbesluit cosmetische producten 2011 (BWBR0029746, in force "van 01-03-2014 t/m heden" when read on 18.10.2026; Stb. 2011, 137), Article 3(2): those same items "zijn in ieder geval gesteld in de Nederlandse taal" (at least in Dutch). Article 3(1): the product information file in Dutch or English. NVWA checklist (nvwa.nl/onderwerpen/cosmetica/checklist-etiketteringsverplichtingen-cosmetica) lists in Dutch: function, instructions for use, warnings or special precautions, content, durability; ingredients by INCI name in order of weight. So English-only is NOT enough for precautions, function, content and durability. The ingredient list (g) and name and address (a) have no language rule in Art 3(2).
- CONFIRMED, Article 19(1)(g): list headed by the term "ingredients" (the Dutch text of the Regulation also keeps "ingredients"); perfume compositions and their raw materials by the term "parfum" or "aroma" (not "fragrance"); substances named in column "Other" of Annex III (the allergens) are listed in addition; descending order of weight, ingredients below 1 % in any order after those above 1 %; 19(6): common ingredient name of the glossary (INCI), otherwise a generally accepted nomenclature. Dutch official wording: date words "bij voorkeur te gebruiken vóór eind ...", or the Annex VII symbols.
- CONFIRMED, CLP (Regulation 1272/2008, consolidated 01.07.2026) Article 1(5)(c): not applicable to "cosmetic products as defined in Directive 76/768/EEC" in the finished state intended for the final user; the CLP text still cites the repealed Directive, and Regulation 1223/2009 Article 38 says references to the repealed Directive are understood as references to the Regulation. Cosmetics Europe guidelines 2011 (section IV.b): flammability labelling of non-aerosol cosmetics is "recommended but not regulated"; the manufacturer assesses the hazard, and any warning must follow the Cosmetics Regulation lettering rules. Regulation 1223/2009 Annex I Part B(2): the assessor states the need for warnings under Article 19(1)(d). No EU-prescribed flammability wording was found.
- DONE later: see section 16 (Dutch strings, bilingual label pack, official Dutch Annex wording; Dutch Annex II is left out of the Dutch pack on purpose).

## 11. Exposure sources, TTC and ToxValDB (Prompt 5, 18 Oct 2026)
- Exposure tables read in full from the PDF pages (rendered as images and checked by eye). SCCS Notes of Guidance 12th rev (SCCS/1647/22 corr. 2): Table 3A (p.27) has no fragrance row; Table 3B (p.28) has none; Table 5 (p.32) has none. Table 4 (p.29), Fragrances: eau de toilette spray SSA 200 cm2, "total body area", 1/day; perfume spray SSA 100 cm2, "area hands", 1/day (printed as is; the body-area wording looks inconsistent). Table 3A deodorant spray: qx 6.54 g/d, 93.7 mg/kg bw/d, fret 1.00, with footnote 3 (includes the inhaled fraction; dermal fractions 23.5 % ethanol-based, 11.4 % non-ethanol, Steiling et al. 2012). Retention for leave-on "mostly a fraction of 1 (100%)", section 3-3.4.1.1, p.21. IFRA Guidance 51st Amendment Table 6, p.28 of 73: Category 4 fine fragrance products, CEL 2.21 mg/cm2/day, SAF 100, aggregate adjustment 0.95 (per-area, for sensitisation QRA).
- NOT OBTAINED: daily amounts for fine fragrance from the habits and practices papers (Hall et al. 2007, 2011), Safford et al. 2015, Comiskey et al. 2015/2017 and Steiling 2012/2014. Searches did not return the figures, and the open copies are hosted on the RIFM resource that reserves text and data mining, so they were not read. They are listed in the app as "to read".
- TTC read from the SCCS text (section 3-5.2, pp.91 to 93): Table 10, p.92, recommended column (Yang et al. 2017): class I 46 ug/kg bw/d (2760 ug/person/d), class III 2.3 ug/kg bw/d (138 ug/person/d), class II treated as III, DNA-reactive 0.0025 ug/kg bw/d (0.15 ug/person/d). Five criteria and exclusions (p.91 to 92). Not acceptable alone for substances regulated under the Cosmetic Regulation (p.91, 93); oral external thresholds; inhalation TTC not mature (p.93). The app offers TTC only with a class, a justification and a confirmation of the criteria; the result is "below TTC, screening only", never a pass.
- ToxValDB licence (checked 18 Oct 2026): Zenodo record 15527355 (v9.6.2 data release, XLSX and MySQL dump, 7.5 GB zip): licence CC BY 4.0. figshare record 20394501 (latest versions): licence CC0. EPA page (epa.gov/comptox-tools/downloadable-computational-toxicology-data): ToxValDB v9.7.0, 249,071 records, 41,855 chemicals, 51 sources; general statement that the data are "free of all copyright restrictions" and "fully and freely available for both non-commercial and commercial use"; it does not address the licences of the 51 underlying sources. NOT embedded: awaiting the owner's decision.

## 12. Prompt 6: remaining items verified against primary sources (18 Oct 2026)
Sources are saved in `data-raw/` (cpnp, eurlex, ifra). Regulation text: consolidated Regulation (EC) No 1223/2009 of 18.05.2026.

### 12.1 CPNP notification (Article 13)
- Article 13(1) lists: (a) category and name(s); (b) name and address of the Responsible Person where the PIF is readily accessible; (c) country of origin if imported; (d) Member State of placing on the market; (e) contact details of a physical person; (f) presence of nanomaterials, with identification and reasonably foreseeable exposure conditions; (g) name and CAS or EC number of CMR 1A/1B substances under Part 3 of Annex VI to CLP; (h) frame formulation allowing prompt and appropriate medical treatment.
- 13(2): at placing on the market, notify the original labelling and, where reasonably legible, a photograph of the packaging. 13(7): update without delay when the information changes.
- CPNP user guide (Commission, last updated 24/05/2017, `https://ec.europa.eu/docsroom/documents/29563/attachments/1/translations/en/renditions/pdf`, copy in `data-raw/cpnp/`).
  - General information tab: industry reference; product name (brand, line, specific name including function) with language; shades; intended for children under 3; Responsible Person; contact person; product no longer manufactured; ready to go on the market; imported (country of origin, end date of responsibility); Member State of first placing.
  - Product details tab: CMR; nanomaterials; category (levels 1 to 3), physical form, special applicator or packaging, formulation name, notification type (predefined frame formulation, exact concentrations or ranges); original labelling and packaging.
  - Appendix Rule 1: % w/w of ethanol and/or isopropanol must be given for all products. Whole-number rounding is allowed; below 1 % may be given as 1 %. Update needed when content changes by more than 5 (declared value below 30 %) or more than 10 (30 % or above).
- UNRESOLVED: the guide is dated 2017; the current portal screens were not seen. The data sheet says so.

### 12.2 PIF (Article 11) and GMP (Article 8)
- 11(1): kept 10 years after the last batch is placed on the market. 11(2): (a) description; (b) the CPSR; (c) method of manufacturing and a statement on compliance with GMP referred to in Article 8; (d) proof of effect where justified; (e) data on animal testing performed by the manufacturer, agents or suppliers, including testing for third-country requirements. 11(3): readily accessible at the address on the label, in a language easily understood by the competent authority.
- The previous template cited Article 18 for the animal-testing statement; that was wrong and is corrected to 11(2)(e).
- Article 8: GMP is presumed where manufacture follows the relevant harmonised standards published in the OJ. The wording of the statement is not prescribed.
- UNRESOLVED: EN ISO 22716:2007 as harmonised under OJ notice 2011/C 123/04 is from a secondary source only (Czech NLF database); the OJ notice was not opened. The ISO 22716 text is paywalled and was not read, so no content of the standard is quoted.

### 12.3 Annex I and Decision 2013/674/EU
- Part A headings (exact): 1 Quantitative and qualitative composition of the cosmetic product; 2 Physical/chemical characteristics and stability of the cosmetic product; 3 Microbiological quality; 4 Impurities, traces, information about the packaging material; 5 Normal and reasonably foreseeable use; 6 Exposure to the cosmetic product; 7 Exposure to the substances; 8 Toxicological profile of the substances; 9 Undesirable effects and serious undesirable effects; 10 Information on the cosmetic product.
- Part B headings (exact): 1 Assessment conclusion; 2 Labelled warnings and instructions of use; 3 Reasoning; 4 Assessor credentials and approval of Part B (the Regulation text reads "Assessor's credentials and approval of Part B").
- Decision 2013/674/EU (OJ L 315, 26.11.2013, p.82; copy `data-raw/eurlex/dec2013-674.txt`): 3.1 a fragrance compound is identified by name, code number and supplier identity, and the qualitative and quantitative information on regulated substances in it is disclosed to the Responsible Person and assessor and included in the report; 3.4.2 evidence of the technical unavoidability of traces of prohibited substances; 4.3.1 for confidential fragrance compounds the mixture manufacturer safety assessment can be provided with a supplier supporting document.

### 12.4 Responsible Person (Article 4) and labels (Article 19)
- Article 4: the RP ensures compliance for each product placed on the market. The EU manufacturer is the RP unless it designates one by written mandate; an importer is the RP for imported products; a distributor becomes the RP if it markets under its own name or modifies the product.
- Article 19(1)(a) to (g), checklist now uses this wording: (a) name and address of the RP, country of origin if imported; (b) nominal content; (c) minimum durability date ("best used before the end of" or the Annex VII symbol) or the PAO symbol where durability exceeds 30 months; (d) particular precautions, at least those in Annexes III to VI; (e) batch number; (f) function unless clear from presentation; (g) ingredient list. Language: see section 10.

### 12.5 Regulation (EU) 2023/1545 (fragrance allergens)
- Thresholds: 0.01 % rinse-off, 0.001 % leave-on, "exceeds". Group entries are declared under one name (for example "Citral", "Rose Ketones").
- Published OJ 27.7.2023, in force on the 20th day after publication, restrictions applicable from 15 August 2023.
- Transition footnotes: (*1) and (*4) non-compliant products may be placed on the market until 31 July 2026 and made available until 31 July 2028; (*2) the same dates, provided the products comply with the restrictions applicable on 15 August 2023. Mapping read from the OJ text: footnote 2 on entries 45, 46, 109, 114, 122, 124, 131, 133, 154, 157, 175 (with 3 on 196, with 4 on 324); footnote 1 on 70 and 88; footnote 4 on the new entries 328 to 371; entries 73 (isoeugenol) and 86 (citronellol) carry none.
- Today (18 Oct 2026) the 31 July 2026 placing-on-the-market date has passed, so a product placed on the market now must already comply.

### 12.6 IFRA Guidance for the Use of IFRA Standards (51st Amendment; copy `data-raw/ifra/guidance.txt`)
- Concentrations are weight/weight % of the finished product (1.3, pp.11 to 12). Limits are "expressed with two significant digits" (6.2, p.33).
- Rounding: no compliance rounding rule exists in the Guidance, so none is applied. UNRESOLVED. The only rounding rule found is for NESIL (two significant figures, rounded down).
- Direct or indirect addition: restrictions apply whether the substance is added directly or through an NCS (1.4, p.12). If an NCS has its own IFRA Standard, both the constituent approach and the NCS standard apply and the lowest drives (7.12, p.66).
- Contributions from other sources: the Annex gives indicative typical levels to be used only when no own or supplier analytical data exist; analytical data replace them (1.4 and 7.11, pp.12 and 66). The XLSX (`data-raw/ifra/annex-other-sources.xlsx`) is imported by `npm run data:ncs` (304 naturals, 1030 constituent rows, 16 Schiff bases; one malformed source row, Cassia bark oil "0..3", skipped and reported).
- Prohibitions: a prohibition does not necessarily exclude an NCS or synthetic material containing the substance as a constituent or impurity. Traces are ALARA under GMP; the concept has no internationally recognised common interpretation, and responsibility lies with the producer and finished-product manufacturer (1.4, p.13). Specifications are purity requirements with a defined maximum of impurities (1.3).
- Schiff bases count as their restricted aldehyde, by default assuming 100 % dissociation (1.1, p.10).
- Dilutions: levels are computed on the finished product, with the material dilution carried through the concentrate share and the pure-material stress view (section 7c).

### 12.7 Implemented in the engine and app (with tests)
- Typical levels from the IFRA Annex can be applied to a natural material only by an explicit assessor click; they are labelled "ifra-annex-typical", cover only restricted constituents, keep the material incomplete, and show a banner, a document alert and a review decision point.
- Schiff bases add their aldehyde at the stated fraction (`alsoContributes`).
- An IFRA prohibition found in the formula can be marked "justified by assessor" with a written justification that stays visible; an exceeded restriction can never be justified away.
- Templates corrected to the wording above (CPNP data sheet, PIF index, CPSR Part A and B, label pack).

## 13. Supplier request pack and CAS verification (Prompt 7, 18 Oct 2026)
- Design rule (owner's instruction, not a regulatory rule): a CAS number is "verified" only when it is read from a supplier document and recorded with the document name and its date. A CAS from the dictionary, PubChem, the IFRA or EU lists, or typed by hand stays "unverified" and is shown in amber everywhere. For a natural, mixture or base, "verified" means a section 3 composition was captured from a supplier document.
- Editing the CAS after capture (so it no longer equals the CAS in the document) removes the verified state.
- A supplier CAS that differs from the library wins, with a warning, and the old number is kept in the record (the Ambrettolide case: supplier 28645-51-4, PubChem 123-69-3).
- The EC number check digit (sum of the first six digits weighted 1 to 6, modulo 11) is checked on capture. Verified against the two supplier EC numbers on file: 204-846-3 and 249-120-7. This is the standard EINECS check-digit scheme; it was not looked up in an official source here, and a number that fails the check is refused rather than corrected.
- Unverified identity is a warning, not a failure: every result row that uses an unverified CAS carries "CAS unverified" in the app and in the documents; the assessor review lists it per material.
- The two supplier-aliases rows (Isoraldeine 95, Ambrettolide) came from pasted extracts, "not the original SDS file" per their own note, so they are NOT treated as verified. They become verified when the SDS is recorded in the tracker form.
- Ready for assessor review: blocked until every material in the formula is verified or has a written exception (reason, date, assessor name). Exceptions are listed in the review decision points and in the review record. If a verified CAS is edited later, the formula is no longer ready.
- Request wording: English, per supplier. Documents asked for: SDS; IFRA certificate of conformity, 51st Amendment (Category 4); allergen declaration of every Annex III substance of Regulation 1223/2009 including the additions of Regulation (EU) 2023/1545, above 0.001 % w/w; certificate of analysis; and, for naturals, mixtures and bases, the full composition. The email also asks the supplier to confirm CAS and EC numbers.
- UNRESOLVED: whether a supplier SDS section 3 range is a sufficient basis for constituent levels. The form can set constituents to the upper bound of each range, flagged "estimated", only when the user ticks the box.
- Attachments are stored in this browser (IndexedDB) on this device only. They are not part of the project export file: keep the originals.

## 14. Naturals and complex substances: ranges, worst case, coverage (Prompt 8, 18 Oct 2026)
These are software rules chosen with the owner's instruction, not regulatory rules. The assessor is asked to confirm or change each one.

1. Ranges. Each constituent stores a minimum, a typical value and a maximum (percent of the material's weight).
   - A single value on the certificate is the typical value and also the minimum and maximum.
   - "a - b" gives minimum a, maximum b and typical (a + b) / 2. This midpoint is an assumption, not a figure from the certificate.
   - "< b" gives minimum 0, maximum b and typical b / 2. Also an assumption.
   - Three numeric columns are read as minimum, typical, maximum and must be in ascending order.
   - The typical value can be edited in the library when the supplier states one.
2. Worst case. Every limit check (IFRA Category 4, EU Annexes II to VI, the what-if helper, the margin of safety and the IFRA pack dry run) uses the maximum of each range. Results show the worst-case level and the typical level side by side. A range can therefore never lower a worst case: with no range, typical and maximum are equal.
3. Label list. The allergen declaration list uses the typical value. Allergens above 0.001 % (leave-on) only at the maximum are shown as "declare if worst case" and listed in the label pack for the assessor to decide. UNRESOLVED: whether a typical value is a sufficient basis for the legal declaration; Regulation (EU) 2023/1545 states the threshold, not the basis of the figure, and the Cosmetic Product Safety Report assessor decides.
4. Roll-up. All constituents of all materials are summed by CAS with every other material before any check, so group entries (IFRA group standards, Annex III group entries, Schiff-base aldehydes) are applied to the sum. A CAS listed twice in one table is merged: typical, minimum and maximum each add up.
5. Coverage. For each natural, mixture and base the software shows the share of the weight accounted for by the listed constituents, at typical and at maximum. Below a threshold (default 90 %, a project setting) the material is flagged incomplete and its composition cannot be accepted. The threshold of 90 % is an example given by the owner, not a regulatory value.
6. Acceptance. The owner accepts a table as the basis of the checks. Acceptance needs: at least one constituent; coverage at or above the threshold; typical values adding up to no more than 100 %; no IFRA typical levels (they list only IFRA-restricted constituents and are not a composition). It lapses when the table is edited.
7. "Minimums only". The banner stays until every natural, mixture and base in the formula has an accepted composition and no formula line is unidentified. Singles are taken as 100 % of their CAS (purity is stored but not applied, see section 7).
8. Import. A table is read as name, CAS, percentage or range in any column order. A CAS in the table is checked (check digit). A row with a name only gets dictionary candidates and is applied only after the owner confirms the CAS or types one; nothing is mapped silently. Rows that cannot be read are listed, not guessed.
9. NOT DONE: real supplier tables for litsea cubeba, coriander, vetiver and elemi were not available, so the tests use constructed tables. Spreadsheets (.xlsx) are not read; save as CSV.

## 15. Handover: status, decisions, open questions, follow-ups (Prompt 10, 19 Oct 2026)

### 15.1 Status
- Checks run on 19 Oct 2026: type checks of engine, datapacks and web clean; ESLint clean (`npm run lint`, new); engine 152, datapacks 20, web 103 tests passed, 1 skipped by design (sample rendering); Windows end-to-end smoke test passed in Edge 155 and Chrome 155 against the packaged page. `npm run check` runs the type checks, lint and all unit tests.
- Pack swap rehearsed with a made-up "52-FAKE-TEST" amendment: importer, diff and dry run behave as expected (`apps/web/src/swap.test.ts`, also loaded by hand in the Data packs tab). The real 52nd Amendment is expected in early 2027; its dates and limits are not verified here.
- Accessibility: axe-core (WCAG 2.0/2.1 A and AA plus best practices) reports no violations on all ten tabs in light and dark mode. Keyboard: tabs use arrow keys, Home and End; a skip link jumps to the content. Information is never by colour alone: every status carries a word (PASS, FAIL, UNVERIFIED, PROVISIONAL), banners carry their message in text. Not done: a screen reader session, a check at 200 % zoom and on a phone, and keyboard use of the file pickers in every browser.
- `npm audit`: 8 findings, all in dev tooling (vite, vitest, esbuild, tinypool, exceljs through uuid). The shipped page does not contain them. Fixing needs major upgrades; listed below.

### 15.2 Decisions in force
Listed in `docs/plan.md`. The ones that are the software's own rules, not regulation, and need the assessor: sections 12.6 (no rounding), 13 (verified CAS), 14 (ranges, worst case, coverage).

### 15.3 Open questions (who answers)
Assessor:
1. Range rules: worst case at the maximum, typical value for the label list, midpoint as the typical value of a range, half of the maximum for "< x" (section 14).
2. Is 90 % of the weight a sensible coverage threshold for accepting a natural's composition?
3. Is a typical value an acceptable basis for the allergen declaration? (section 14, item 3)
4. Daily amount of use of a fine fragrance, and its source. No default exists.
5. Rounding when comparing with a limit (section 12.6).
6. How to check CMR 1A/1B substances (CLP Annex VI Part 3) for a perfume.
7. Whether SDS section 3 ranges are an acceptable basis for constituents (section 13).
8. Dutch label strings: native-speaker check of the own translations, the NVWA position on adding English next to Dutch, and whether instructions for use need Dutch beyond the precautions (section 16).
9. GMP statement content for the PIF.
10. When an unverified CAS can go to review by exception, and the wording of that exception.
Owner:
11. Real supplier SDS and composition tables for the 51 lines (naturals first); record them in the Supplier documents tab.
12. Who checks the Dutch label strings (native speaker) and who asks the NVWA.
13. Whether the ISO 22716 text and the OJ notice for the harmonised standard can be obtained.
Open sources: CosIng dataset terms and legal notice (INCI names), ECHA terms, SpheraCosmolife download, the habits and practices papers for daily amounts, ToxValDB (not used, owner's instruction).

### 15.4 Ten most valuable follow-ups, in priority order
Effort is a rough estimate for one developer who knows the repository, in working days of software work; waiting time for people and suppliers is not counted.

| # | Follow-up | Why | Effort |
|---|---|---|---|
| 1 | Hold the assessor session (`docs/assessor-review-session.md`) and turn the issues into tasks; settle questions 1 to 10 | Everything else depends on what she will sign | 0.5 day prep done; 1 session, then 1 to 2 days of changes |
| 2 | Record supplier SDS and compositions for the 51 lines in the example | Without them every CAS is unverified and every natural is a minimum | 1 to 2 days of data entry (owner), 2 to 4 weeks elapsed |
| 3 | CMR and CLP check: import CLP Annex VI Part 3 and flag matches | The largest legal check still missing (Article 13(1)(g)) | 2 to 3 days after the source and its terms are confirmed |
| 4 | Have a native speaker and the NVWA position check the Dutch label strings, then set `confirmed` in `labelStrings.ts` (Prompt 4 itself is done, section 16) | Dutch is required for content, durability, precautions and function on a Dutch label | 1 day plus waiting |
| 5 | Open the Word files in Word and print the PDFs; fix layout and the contents field | Layout was checked only in HTML and XML | 1 day |
| 6 | Points of departure for the top 30 substances by level, with sources (assessor input), and decide on ToxValDB | Margins of safety are empty today | 2 to 3 days of software and workflow, mostly assessor work |
| 7 | Include attachments in project export and folder backups | Attachments live only in the browser | 1 to 2 days |
| 8 | Adopt the real 52nd Amendment when published: build, diff, dry run, adopt, rerun tests | Planned for early 2027 | 1 day plus waiting |
| 9 | Upgrade vite and vitest, close the audit findings, add one command that also runs the packaged end-to-end test | Maintenance, so the owner can keep it healthy | 0.5 to 1 day |
| 10 | Automate the Annex III "needs assessor decision" cases and add CosIng INCI names for the label list | Fewer manual decisions, correct INCI | 3 to 5 days, after the CosIng terms are known |

## 16. Bilingual labels and the language rule (Prompt 4, completed 19 Oct 2026)
Everything below was re-read on 19 Oct 2026. Copies are in `data-raw/` (not in git): `eurlex/art19.txt` and `art19-nl.txt` (consolidated Regulation of 18.05.2026), `nl/wetten-2026-10-19.html` (sha256 65609927e29f) and `.txt`, `nl/nvwa-checklist.html` (sha256 45893777ec6f) and `.txt`, `ce/labelling2011.txt`, `eurlex/clp-art1.txt`, `clp-20260701-nl.txt`, `aerosol-75-324.txt`.

### 16.1 Which items must be in Dutch (step 1)
- CONFIRMED, primary: Regulation (EC) No 1223/2009, Article 19(5): the language of the information in points (b), (c), (d) and (f) of paragraph 1 and in paragraphs 2, 3 and 4 is determined by the law of the Member State where the product is made available to the end user. Dutch text: "wordt bepaald door de wetgeving van de lidstaten waarin het product aan de eindgebruiker wordt aangeboden".
- CONFIRMED, primary: Warenwetbesluit cosmetische producten 2011 (BWBR0029746, Stb. 2011, 137), "Geldend van 01-03-2014 t/m heden", Article 3(2): the items of Article 19(1)(b), (c), (d), (f) and paragraphs 2 to 4 "zijn in ieder geval gesteld in de Nederlandse taal" (are in any case in Dutch). Article 3(1): the product information file is in Dutch or English. Article 3(3): for loose products the information is on a notice or leaflet next to the product.
- So Dutch is required for: (b) nominal content, (c) durability or period after opening, (d) precautions, (f) function, and paragraphs 2 to 4. No language rule in these provisions for (a) name and address, (e) batch number, (g) ingredient list (INCI names, Article 19(6)).
- Guidance, not law: the NVWA checklist (nvwa.nl, "Checklist etiketteringsverplichtingen cosmetica en spuitbussen") lists function, instructions for use ("gebruiksaanwijzing"), warnings or special precautions, content and durability as items that must also be in Dutch, and notes that the rules differ per EU country. It adds "instructions for use", which the decree does not name separately; the drafts follow the cautious reading and treat instructions as part of the Dutch precautions.
- Secondary, 2011: Cosmetics Europe labelling guidelines, Annex 1, list "Dutch" for the Netherlands, on the basis of the national implementation of the old Directive. Consistent with the above.
- UNRESOLVED: whether English may be added next to the Dutch. "In ieder geval" (at least) suggests yes. This is a reading of the text; the NVWA position was not found and is still to be confirmed.
- UNRESOLVED: whether the NVWA expects Dutch for anything beyond the items above (for example the ingredients heading). The Regulation's own Dutch text keeps "ingredients", "parfum" and "aroma".

### 16.2 Ingredient list rules (step 4), from Article 19(1)(g) and 19(6)
- Preceded by the term "ingredients" (the Dutch text keeps „ingredients”).
- Perfume compositions and their raw materials: "parfum" or "aroma". The Regulation does not use "fragrance". (INCI "Parfum" is the EU name.)
- Substances named in column "Other" of Annex III are indicated in addition to parfum or aroma. Thresholds (Regulation (EU) 2023/1545): above 0.001 % leave-on, 0.01 % rinse-off.
- Descending order of weight at the time of addition; ingredients below 1 % may follow in any order after those above 1 %.
- Common ingredient name of the glossary (Article 33); otherwise a generally accepted nomenclature (19(6)). Nanomaterials: name followed by "(nano)". Colourants: any order after the other ingredients, CI nomenclature.
- Impurities in raw materials and technical aids not present in the final product are not ingredients.
- Secondary (Cosmetics Europe 2011, III.3): solvents or carriers added to the product are listed; those inside the perfume composition are covered by "Parfum".
- UNRESOLVED: the text does not say where an allergen above 1 % goes (by weight among the ingredients, or after Parfum). The draft lists allergens after Parfum in descending order, which is common practice.
- UNRESOLVED: INCI names were taken from the Annex III glossary names in the data pack; CosIng was not consulted.

### 16.3 CLP and flammability (step 5)
- CONFIRMED, primary: CLP Regulation (EC) No 1272/2008, consolidated 01.07.2026, Article 1(5)(c): not applicable to "cosmetic products as defined in Directive 76/768/EEC" in the finished state intended for the final user. The text still cites the repealed Directive; Regulation 1223/2009 Article 38 states that references to the repealed Directive are read as references to this Regulation (read earlier, section 10).
- CONFIRMED, secondary (Cosmetics Europe 2011, IV.b): flammability labelling of non-aerosol cosmetics is "recommended but not regulated"; the manufacturer assesses the flammability hazard under normal and reasonably foreseeable use; a warning, if thought appropriate, must follow the Cosmetics Regulation lettering rules (indelible, easily legible, visible).
- No EU provision prescribes flammability wording for cosmetics. The drafts offer "Flammable." (own) plus the CLP Annex IV P210 sentence as a model only: EN "Keep away from heat, hot surfaces, sparks, open flames and other ignition sources. No smoking." NL „Verwijderd houden van warmte, hete oppervlakken, vonken, open vuur en andere ontstekingsbronnen. Niet roken.” (official Dutch CLP wording). Whether to warn, and the hazard class, is for the assessor (ethanol at the product's concentration: flash point not determined here).
- CONFIRMED, primary (original 1975 text; amendments not read): Directive 75/324/EEC Article 2 defines an aerosol dispenser as a non-reusable container holding a gas compressed, liquefied or dissolved under pressure, with a release device. A manual pump spray is therefore not an aerosol dispenser; the aerosol labelling rules (summarised in Cosmetics Europe 2011, IV.a, and pointed to by the NVWA page) apply only if the product is sold in such a container.

### 16.4 Dutch strings (step 2)
- Resource file `apps/web/src/labelStrings.ts`: every English label string has its Dutch next to it, with a source kind: official Dutch text of Regulation 1223/2009 (extracts), official Dutch wording of CLP Annex IV (a model), wording of the NVWA checklist, or own translation. Own translations are not official.
- Every document marks every Dutch string "Translation to be checked by a native speaker and the NVWA position", with its source kind, until `confirmed` is set for that string in the resource file. None is confirmed. A test enforces the marking on every row.
- Tests compare the quoted Dutch Article 19 extracts and the P102 and P210 lines with the saved official texts (skipped when `data-raw/` is absent).

### 16.5 Official Dutch Annex wording
- `npm run data:annexes-nl` now builds `out/eu-annexes-nl.json`: the official Dutch "Other" and "wording of conditions of use and warnings" columns for Annexes III to VI, checked entry by entry against the English pack (same references and CAS numbers, 626 entries). The Dutch text prints Annex III entry 151a as "151 bis" and entry 373 behind a quotation mark; both are now read as the English reference.
- Dutch Annex II is left out of the Dutch pack: it prints entry 1598 as 1597 and shows 1033 differently, and Annex II has no wording column. The parity problem is reported as a note, not hidden. The English pack is unchanged by the tolerant reading (compared before and after).

### 16.6 Correction to an earlier statement
- The drafts used to say that hexyl salicylate (Annex III entry 380) "requires" the warning "Not to be used in preparations for children under 3 years of age". That was imprecise. The text is in column "Other", with an exception ("with the exception of (d) 'Toothpaste' and (f)"; Dutch „behalve d) “Tandpasta” en f)”), and is a condition of use, not label wording. The column "wording of conditions of use and warnings" is empty for every substance found in the golden formula. The drafts now list such conditions as conditions for the assessor to decide, and list real wording-column text (for example entry 4, "Contains ammonia") as label wording, from the Annex data.

## 17. The library follows the formula; archive; substance browser (Prompt 11, 19 Oct 2026)
These are software behaviours chosen with the owner, not regulatory rules.

### 17.1 The library is the current formula
- The Material library tab, its counts, Results, Supplier documents and every generated document use only the materials that the current formula text uses. Unused entries are not shown and do not count.
- A formula line has its own entry unless its normalised name or alias is the same as that of an entry (and, where the line names a supplier in brackets and the entry has a different supplier set, it is not the same entry). A shared CAS number alone never merges or restores anything. Two entries with the same CAS stay separate entries; both show a note "Shares CAS ... with ...: same substance, separate entry because the name or supplier differs", and both lines count in every sum. Example: Hedione HC and Hedione (Firmenich) (CAS 24851-98-7) are two lines, two entries, with the note on both; in the golden formula that gives 51 lines and 51 entries. The same applies to naturals that share a dictionary entry.
- Why: merging on CAS alone hid differences that matter for the paperwork (supplier, grade, documents, SDS) behind one entry. An earlier version of this behaviour (merge on CAS) was withdrawn on 19 Oct 2026 at the owner's request.
- "Work of a person" (used to decide what is worth keeping in the archive and shown in tests) means: supplier or email, INCI, purity, dilution or solvent, a confirmed or manually entered identity, any document beyond "not requested", SDS section 3 data, constituents, an accepted composition, an exception, or IFRA typical levels. What the dictionary fills in is not work.

### 17.2 The archive
- Entries the formula does not use move to `project.archive`, whole. They keep CAS, identity status and confirmation, supplier, documents with dates, SDS data and compositions with their acceptance state. The archive is part of the project and of the export file; it is not part of the input hash, so changing it never makes a report outdated. An old project without an archive gets an empty one, and on first opening its unused entries are moved to the archive.
- A line that matches an archived entry by normalised name or alias restores it untouched (the supplier condition of 17.1 applies to alias matches). A line with only the same CAS does not restore it: it gets its own new entry.
- A composition acceptance still lapses if the table was edited (section 14).
- Timing: while typing, entries move to and from the archive at once but no new automatic entry is created; a paste (a jump of more than 15 characters), leaving the field, loading a version or the example creates the entries. Typing therefore cannot fill the archive with half-typed names.
- Archive view at the bottom of the Material library tab, collapsed: Restore, Delete permanently, Delete all archived. Nothing is deleted without a click; "Delete all" asks again. Restore asks for a dilution and a weight and appends a line to the formula (a line needs a weight; the library only shows what the formula uses).
- Start new formula clears the formula text, its saved versions, its assessor review and its justifications, and keeps the archive, the points of departure and the exposure settings, after a confirmation. Start a completely empty project deletes everything, after a confirmation.
- Comparing formula versions (What-if tab) matches the lines of an older version against the library and the archive, so an older formula is still checked with the entries it used.

### 17.3 Substance browser
- Tab 9, read-only. Searches the substance dictionary, IFRA 51 (Category 4), the Annex III allergen list, the IFRA annex on naturals and Schiff bases, and Annexes II to VI of Regulation 1223/2009 by name, alias or CAS (at least two characters). One page per substance: every limit that applies with its standard type (IFRA: Prohibition, Restriction, Specification; EU: Annex II prohibition, III restriction, IV to VI allowed with conditions), the source and the pack version. "Add to formula" asks for a dilution and a weight. It holds no RIFM and no OpenFoodTox data and makes no network request.
- A substance that no pack lists is shown as "not listed in the loaded packs", which is not a statement that it is unrestricted.

### 17.4 Counts on the 51 then 19 line case (fixtures/golden-formula.csv, fixtures/formula-19.csv)
| | Before (library only added) | After |
|---|---|---|
| Paste the 51 lines | library 51 | library 51, archive 0 |
| Then paste the 19 lines | library 60 (19 used) | library 19, archive 41 |
| Results and Supplier documents | 19 lines, 19 materials | 19 lines, 19 materials |
| Paste the 51 lines again | library 60 | library 51, archive 9 |
In the 19-line formula, Hedione (Firmenich), Hedione and Methyl dihydrojasmonate share CAS 24851-98-7: three lines, three entries, each with the shared-CAS note.

## 18. Eight trade names get a CAS (Prompt 12, 19 Oct 2026)
CAS numbers supplied by the owner with their sources; the checksums of all eight, and of the Clearwood alternate, were checked again in a test. Rows are in `packages/datapacks/seed/supplier-aliases.json`, retrieval date 2026-10-19. I did not open the pages myself: the sources are as stated by the owner. None of this is a supplier document.

| Formula name | CAS | Source given | Status in the dictionary |
|---|---|---|---|
| Romandolide (Firmenich) | 236391-76-7 | thegoodscentscompany.com/data/rw1612281.html (also listed as "musk methyl propionate") | `public-web-source`: unverified, public web source |
| Applelide (IFF) | 478695-70-4 | owner's supplier, confirmed by thegoodscentscompany.com/data/rw1033091.html (edenolide; the page says "sum of isomers") | `owner-stated`: supplier-listed by owner, no SDS yet |
| Pamplefleur (IFF) | 92585-24-5 | thegoodscentscompany.com/data/rw1047231.html (2-methyl-4-phenylpentan-1-ol) | `public-web-source` |
| Clearwood (Firmenich) | 84238-39-1 (EU CAS, from the supplier); alternate 1450625-49-6 | owner's supplier; alternate from thegoodscentscompany.com/data/rw1085861.html | `owner-stated` |
| Stemone (Givaudan) | 22457-23-4 | owner's supplier, confirmed by thegoodscentscompany.com/data/rw1010311.html (isomers possible) | `owner-stated` |
| Jasmolactone | 32764-98-0 | owner's supplier, confirmed by scentspiracy.com (racemic) | `owner-stated` |
| Pharaone (Givaudan) | 313973-37-4 (the active, sold as 10 % in dipropylene glycol) | owner's supplier, confirmed by thegoodscentscompany.com/data/rw1584171.html | `owner-stated` |
| Ambrostar (Symrise) | 1357064-95-9 | owner's supplier, confirmed by a thefragrancefoundry.com page | `owner-stated` |

- A CAS from a product page, a label or a public database is NOT a dated supplier document. All eight stay "unverified" (amber) in the engine and in every document until the SDS section 3 is recorded with its date (section 13). Confirming the identity in the library (the "auto-matched" tag) is not verifying.
- New dictionary status `public-web-source` (rank 3, below the owner's supplier and above an official-list entry for ordering, and treated as an automatic match, not a weak one). Pamplefleur, Stemone and Jasmolactone also had a PubChem name-match row (weak source, "choose a candidate"); the new rows replace that weakness, so those three now match automatically.
- Clearwood: 84238-39-1 is the CAS in every check (EU Annexes, IFRA, allergens, margin of safety). 1450625-49-6 is stored as `relatedCas`, shown in the library entry ("Related CAS of this product") and is in no check. The entry note says: two CAS numbers on record, confirm with the supplier SDS. Clearwood is treated as a single material at 100 % of the CAS because the owner gave one CAS; whether it is really a single substance is not known (UNRESOLVED, for the SDS).
- Pharaone: the CAS is the active. The formula line carries the dilution (0.10): the amount counted for 313973-37-4 is weight x 0.10; dipropylene glycol is not counted anywhere. Tested.
- Result for the golden formula: all 51 lines resolve automatically (before: 43 automatic, 3 to choose, 5 with no match), 46 with a CAS; the five naturals without a CAS (Vetiver oil Haiti, Litsea cubeba fruit oil, Elemi resinoid, Coriander seed oil, Cassis base 345B) and Vertofix (a mixture) are the six "constituents unknown". All 46 CAS are unverified (before: 38). Golden numbers are unchanged; isoeugenol still fails Annex III entry 73 at 0.0604 % against 0.02 %.
- Header row: a first row of column titles (Material, Dilution, Weight and similar, in any delimiter) is skipped without a warning. A header is recognised only as the first row, with no number in the dilution and weight cells and at least two title words. Any other row that is neither a header nor valid data is still reported.
- IFRA status: where the stricter EU Annex cap that applies to the substance is exceeded, the IFRA row reads "IFRA PASS, EU FAIL" (or "IFRA FAIL, EU FAIL") in the failure colour, in the app and in the documents; the other tags (provisional identity, CAS unverified, specification) stay.

## 19. Annex I alignment (Prompt 13), in progress

Step 2, margin of safety (22 Oct 2026). Source: SCCS Notes of Guidance 12th revision (SCCS/1647/22 corrigendum 2), 3-5.1.1.4 to 3-5.1.3, printed pages 87 to 89.

- MoS = adjusted PoDsys / SED, target 100 (Decision 2013/674/EU, 3.8.4). Before this step the app divided the PoD by the SED as if every PoD were already an internal dose. An oral PoD is now converted first.
- Oral PoD to PoDsys: default 50 % oral absorption (PoD / 2). 10 % only with evidence of poor oral bioavailability, recorded with its source. A measured oral absorption wins over both. (3-5.1.2, p.89.)
- Corrections applied to the PoDsys: dosing days per week / 7; a LOAEL is divided by 3 by default, up to 10 only with a written justification; a 28-day study (no 90-day study) is divided by 3; a BMDL is not corrected. A missing study duration is not guessed: the result is provisional.
- SED: the percentage method (equation 5) stays the default. Equation (4), DAa x 10^-3 x SSA x fappl / bw, is used for a substance with a measured dermal absorption (ug/cm2) plus a skin surface area and applications per day, each with a source. The dermal fraction of an ethanol-based spray, 23.5 % (Table 3A footnote 3, p.27, Steiling et al. 2012), is off by default and multiplies the percentage SED only when chosen.
- A dermal or inhalation study gives NEEDS ASSESSOR DECISION and no MoS. The assessor may enter the internal dose (PoDsys) directly for any route, with a citation and a written justification; that result stays provisional until she confirms it. The software divides by no dermal absorption. Inhalation is not modelled: only an explicit NOT ASSESSED row, and an optional SEDinh the assessor calculated, shown and used in no MoS. The factor of 29 (oral to inhalation, p.89) is named in the message and not applied.
- Earlier PoD entries have no route. They load as route "oral" (inhalation or dermal if the old free-text route says so), flagged "route not confirmed", and the MoS is provisional until the assessor chooses the route and saves the entry.
- Review: each substance in the needs-decision state gets a decision point `podsys:<cas>`, as does each entered internal dose.

Open questions
- How does the assessor convert a dermal-study PoD to PoDsys? The NoG is silent (3-5.1.2, p.88 to 89; p.67). Until answered the app gives no number.
- What internal-dose basis does the assessor accept for an inhalation study? Same silence; the factor of 29 on p.89 is a default for converting oral to inhalation and is not applied.
- Is the spray dermal fraction (23.5 %) acceptable for this product? Off by default; the assessor decides.

Step 3, Part A as structured records (23 Oct 2026). New tab 4b "Finished product". Source: Decision 2013/674/EU sections 3.1 to 3.10 (text in `data-raw/eurlex/dec2013-674.txt`), NoG 12 Appendix 9 pp.148 to 150 (`data-raw/sccs/nog12.txt`). The software captures evidence and never judges it.

- Section status: every Part A section 1 to 10 is PROVIDED (the records exist), NOT RELEVANT with a justification, or MISSING. Provided never means adequate. A missing section enters the unresolved list of every document. A justification entered for a section is copied into Part B 3.5 with a validation box, and into a review decision point `justify:A#`. This implements the Decision's rule that the absence of data is justified in Part A and the justification repeated and validated in Part B.
- 3.1: other ingredients with function and weight percent; the concentrate share plus the other ingredients must add up to 100 % w/w (tolerance 0.05 points; a warning, never a block). Ethanol % w/w is stored once and reused by the microbiological section and the CPNP data sheet. Function per raw material is on the material record.
- 3.2.1 and 3.4.1: purity, main impurities, reference method and certificate per raw material, on the material record. 3.2.2: finished product specification rows (parameter, limit, method, result, date). 3.2.3: stability study; it stores the saved formula version number and its hash; a banner shows when the formula now in the project differs from the tested one or has unsaved edits. Minimum durability or period after opening (Article 19(1)(c), section 12.4) with a justification; the assessor sets the protocol.
- 3.3: the three categories of 3.3.2 as printed. At more than 20 % ethanol the app drafts a justification citing Decision 3.3.2 (1) and NoG Appendix 9 p.148, plus the raw-material note of 3.3.1; the owner edits it and the assessor validates it. It quotes and paraphrases no ISO 29621 text (the standard was not read). At 20 % or lower the page says challenge test and finished-product tests are needed and offers result fields against the limits of NoG Table A.9, p.149 (EN ISO 17516:2014: total aerobic mesophilic microorganisms 1 x 10^2 CFU per g or ml for children under 3, eye area and mucous membranes, 1 x 10^3 for other products, out of limit above 200 and 2 000; absence in 1 g or 1 ml of E. coli, P. aeruginosa, S. aureus, C. albicans). The GMP reference is EN ISO 22716 by name only; its content was not read (section 12.2).
- 3.4.2 and 3.4.3: packaging components with material, supplier, declaration, migration evidence and light protection; a justified Annex II presence or IFRA prohibition needs evidence of technical unavoidability and an ALARA statement, shown in section 4 and as a review point.
- 3.5 and 3.6: intended use, foreseeable use, four misuse cases each linked to a warning of the label module, and the seven conditions of use (a) to (g) as a table. Artwork is referred to by file name, not embedded.
- 3.8.2: the profile matrix has one cell per substance and endpoint. The endpoints are those printed in the Decision, in its order; the app text states no count. A cell holds data with its source, or "not relevant" with a justification, or "addressed by an IFRA Standard", which only the assessor chooses and which needs the standard and a link to the certificate. An incomplete cell counts as missing. The software ships no toxicity data.
- 3.9: log with date, description, batch, causality (very likely, likely, not clearly attributable, unlikely), serious or not, and for serious effects the date notified to the authority and the form. Counts per year and the first sale date are shown.
- 3.10: animal testing statement (Article 11(2)(e)) with the date the owner checked it against supplier declarations; references to supplier safety assessments. New document kinds: "Supplier safety assessment of a fragrance compound" (Decision 3.1 and 4.3.1; required for a mixture or base, not for a natural or a single material) and "Packaging declaration" (a request text exists; it is not required per material).
- Input hash: hashed are the ingredients, ethanol, specifications, stability, microbiology, packaging, unavoidability evidence, use, matrix, not-relevant justifications, other information, and the material function and specification (on the material record). Not hashed: the undesirable effects log and the free notes, which must still reach the assessor: Part A section 9 and tab 4b show a banner when an entry was made after the review was frozen. A project with an untouched product record keeps the hash it had before. Each of these is tested.
- Attachments (packaging declarations, artwork, notification forms) stay in this browser only and are not in the project export. The same warning is shown next to every attachment field, and in Known limitations. Including attachments in the export was not done.
- Known gap: the document builders print the matrix as a grid of codes plus a list of the filled cells; a wider layout was not tried in Word.

Open questions added by step 3
- Does the assessor accept the draft microbiological justification, and in what words?
- Minimum durability or PAO for a fine fragrance in a glass bottle with a pump, and the stability protocol (conditions, duration, checkpoints).
- Which endpoints are addressed by an IFRA Standard, and with which certificate.

Step 4, Part B (23 Oct 2026). Source: Decision 2013/674/EU section 4 (`data-raw/eurlex/dec2013-674.txt`).
- 4.1: the conclusion options are the three printed ones (safe, safe with restrictions, not safe), as unticked boxes, with the legal-framework line (Regulation (EC) No 1223/2009, Article 3). The conclusion box stays empty.
- 4.3.1 and 4.3.2: Part B 3.6 follows the three steps for substances and mixtures; 3.7 follows the three aspects for the product. Part A records for stability, microbiology and packaging are shown with their state. For a mixture or base bought as a fragrance compound the table shows the status of the supplier's safety assessment (Decision 4.3.1) and a line for the assessor.
- 4.3.2, re-assessment: legal change (data pack versions in the input hash), new toxicological data (points of departure, exposure and the matrix are hashed) and changes in formulation or specifications (formula, materials and product records are hashed) are tied to the existing outdated flag. Changed conditions of use and a rising trend of undesirable effects are fields for the assessor; the trend row shows the counts per year of the log. The log itself is not hashed (section 19, step 3). A review decision point `reassess:triggers` records the assessor's tick.
- 4.4: name, address, qualification, institution, date and signature stay empty; two boxes for the proof of qualification (diploma; proof of equivalence for a third-country diploma). The remark on electronic release is quoted in substance only.
- Not done: children under three and external intimate hygiene need a specific assessment under 4.3.2; Part B only states that the product is not so intended unless the assessor says otherwise.

### 19.1 Sources, printed pages and what was not read (Prompt 13, closing)
- Decision 2013/674/EU: sections 3.1 to 3.10 and 4.1 to 4.4 read in full from `data-raw/eurlex/dec2013-674.txt`. The page has no anchors, so sections are cited by number.
- SCCS Notes of Guidance 12th revision (SCCS/1647/22, corrigendum 2), `data-raw/sccs/nog12.pdf`, byte-identical to the file at the link below. Printed page = PDF page minus 4. Read: 3-3.5.4 equations for the SED (pp.42 to 44), Table 3A footnote 3 (p.27), Table 4 (p.29), 3-5.1 to 3-5.1.3 (pp.87 to 89, margin of safety), p.67, 3-5.2 (pp.91 to 93, TTC), Appendix 9 (pp.148 to 150, microbiology, Table A.9 on p.149). The Notes of Guidance 12th revision have no finished-product stability section; the Decision's reference to the CTFA and COLIPA stability guideline (2004) was not obtained.
- Not read (paywalled or not available): EN ISO 29621, EN ISO 17516:2014 (its limits are read from NoG Table A.9), EN ISO 22716, the CTFA and COLIPA stability guideline, the Commission guidelines on serious undesirable effects.
- Decisions made in this prompt: the dermal and inhalation cases give no number (sections above); the endpoints of Decision 3.8.2 are used as printed and no count is stated in the app text; no data about toxicity ships with the app.

Link list (opened on 22 October 2026; "browser" = opened by hand in the built-in browser, "script" = fetched by `npm run links:check`; the `#page=` jump into the NoG PDF was not tested in a PDF viewer; EUR-Lex cannot be checked by script)

| Source | Link | Checked by |
|---|---|---|
| Decision 2013/674/EU | https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013D0674 | browser |
| Regulation (EC) No 1223/2009, consolidated 18.05.2026 | https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02009R1223-20260518 | browser |
| Regulation (EU) 2023/1545 | https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023R1545 | browser |
| SCCS Notes of Guidance 12th revision | https://health.ec.europa.eu/system/files/2023-12/sccs_o_273_final.pdf | script |
| Commission CPNP user guide (2017) | https://ec.europa.eu/docsroom/documents/29563/attachments/1/translations/en/renditions/pdf | script |
| Warenwetbesluit cosmetische producten 2011 | https://wetten.overheid.nl/BWBR0029746 | script |
| NVWA labelling checklist | https://www.nvwa.nl/onderwerpen/productveiligheid/cosmetica/checklist-etiketteringsverplichtingen-cosmetica | script |

### 19.2 Questions for the assessor, collected
1. Point of departure to PoDsys: is the 50 % default oral absorption accepted, and how are the LOAEL, 28-day and dosing-regimen factors handled? How is a dermal-study PoD converted (the NoG is silent: 3-5.1.2, pp.88 to 89; p.67)?
2. The microbiological rationale text: is the draft for a product above 20 % ethanol accepted, in which words?
3. Minimum durability or PAO for this product, with its justification and the stability protocol.
4. Will a dermal SED from a measured absorption in ug/cm2 (equation 4) be used, or only the percentage method? Is the 23.5 % spray fraction acceptable?
5. The inhalation route for a pump spray: how is it treated? The software states NOT ASSESSED and accepts the assessor's own SEDinh.
6. Which endpoints are addressed by IFRA Standards, and with which certificates?
7. Does the assessor accept Part A justifications as written when repeating them in Part B?
(Listed with the earlier questions of sections 15 and 16; the session script `docs/assessor-review-session.md` has them as questions 16 to 21.)
