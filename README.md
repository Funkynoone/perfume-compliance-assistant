# Perfume Compliance Assistant

**How this was made:** I am a perfumer, not a software engineer. The code was written by Claude Code (an AI coding agent)
while I specified the workflow with my safety assessor's needs in mind, reviewed the outputs and sent corrections back.
It has not been reviewed or approved by a qualified safety assessor and must not be used as a substitute for one.
Sample documents in `docs/samples` use a test formula ("golden formula"), not a real product.

**Not in this repository:** the downloaded source data (IFRA Standards overview, the consolidated EU Regulation text, SCCS and
other primary documents) and the data packs built from them. They are not mine to redistribute. Download them as described in
"Updating data" and rebuild the packs before running the app. The Windows release package is also not included.

A local, offline web app that helps a hobbyist perfumer in the Netherlands prepare the safety paperwork for a fine fragrance sold in the EU. The perfumer is the Responsible Person. A qualified safety assessor reviews and signs. **The software never concludes and never signs.** Every document it produces is a DRAFT.

Status on 19 October 2026: feature complete for the plan's phases. The label pack and Part B show English and Dutch, but every Dutch string still has to be checked by a native speaker and the NVWA position. Not yet reviewed by the assessor. Read [Known limitations](#known-limitations) before relying on any result.

## What it does

- Pastes a formula (material, dilution, weight) and matches names to CAS numbers.
- Checks the formula against IFRA 51st Amendment (Category 4), Annexes II to VI of Regulation (EC) No 1223/2009 (full text, 2388 entries, consolidated 2026-05-18) and the Annex III fragrance allergens (Regulation (EU) 2023/1545).
- Rolls up constituents of naturals, mixtures and bases with ranges (worst case at the maximum, label list at the typical value) and shows how much of each material is accounted for.
- Tracks supplier documents, writes request emails per supplier, captures SDS section 3, and marks a CAS as verified only when it comes from a supplier document.
- Keeps the material library in step with the current formula (one entry per differently named line, unused entries in a hidden archive that comes back when a line matches by name or alias; entries that share a CAS are never merged and say so) and offers a read-only substance browser.
- Records the finished product for Part A (tab 4b Finished product): the other ingredients and their percentages, raw material and finished product specifications, the stability study with the formula version tested, the microbiological category with a draft justification, packaging, traces, use and misuse linked to warnings, a toxicological profile matrix per substance and endpoint, the undesirable effects log and the animal testing statement. Each Part A section is Provided, Not relevant (justified) or Missing; the justifications are carried into Part B for the assessor to validate. The software records evidence and never judges it.
- Computes margins of safety once the assessor enters points of departure and an exposure value with sources. TTC is a screening option only.
- Helps reformulate (what-if), keeps formula versions, and flags reports as outdated.
- Lists every stage of the safety report and the PIF in order (tab 0 Stages): what to do, who does it, the evidence, how far the app has a record of it, and where the rule comes from, with a reference and a link (EUR-Lex, the SCCS Notes of Guidance with the printed page, and others). A status only says whether a record exists; it never concludes.
- Drafts nine documents as Word and PDF: CPSR Part A and Part B (each heading with its "Where to find the rule"), IFRA summary, allergen and label pack, PIF index, CPNP data sheet, supplier tracker, assessor review record, stages checklist.

## Run it

Owner (Windows 11): unzip the package, double-click `PerfumeCompliance.html` (or `Start.bat`). Start with `README.txt` inside the package. Nothing is installed and nothing leaves the computer.

Developer:

```bash
npm install
npm run web            # dev server on http://localhost:5173
npm test               # engine and data pack tests
npm -w @pc/web test    # web tests
npm run lint           # ESLint, including accessibility rules
npm run package        # builds release/PerfumeCompliance-Windows-<date>.zip
npm run test:e2e       # Edge and Chrome smoke test of the packaged page
npm run docs:samples   # regenerate the sample documents in docs/samples
npm run links:check    # development only: requests every link of the stages guide (EUR-Lex blocks scripts: listed for a manual check)
```

Type checks: `npx tsc --noEmit` in `packages/engine`, `packages/datapacks` and `apps/web`.

## Layout

| Path | What |
|---|---|
| `packages/engine` | Calculation and rules, no UI, no network. Every rule has a test. |
| `packages/datapacks` | Importers that build the data packs from primary sources (IFRA overview XLSX, EU consolidated regulation, allergen annex, IFRA annex on other sources). |
| `apps/web` | The React app. `src/limitations.ts`, `src/openPoints.ts`, `src/labelStrings.ts` and `src/stageData.ts` (the stages and their references) hold wording that must stay in resource files. |
| `config/doc-template.json` | Fonts, logo, header text and page options for the documents. |
| `docs/rules.md` | The rules, sources and decisions. The first place to look. |
| `docs/plan.md` | Plan and status. |
| `docs/assessor-review-session.md` | 30-minute script for the session with the assessor. |
| `docs/samples` | The nine documents for the golden formula. |
| `fixtures` | The golden formula and the isoeugenol regression fixture. |
| `data-raw` | Downloaded source files. Not in git. |

## Standing rules

No invented regulatory numbers, CAS numbers, dates or citations. No RIFM or OpenFoodTox content (licence). No LLM in the calculation path. No telemetry and no runtime network calls. Anything not checked shows as "not checked" or "partial", never as pass. Label text and legal wording live in resource files. Engine changes come with tests; the golden tests stay green unless a legal finding changes one.

## Updating data

When the 52nd IFRA Amendment is published (expected early 2027):

1. Download its Standards Overview XLSX into `data-raw/ifra52/`.
2. `cd packages/datapacks && node src/build-ifra.ts ../../data-raw/ifra52/overview.xlsx 52 out/ifra-52.json`.
3. In the app, tab 7 Data packs, load the candidate for the diff and the effect on the current formula. Nothing is replaced.
4. To adopt it, build it as the loaded pack and rerun `npm run data:build`, then `npm test`. Reports record the pack they used; frozen reviews turn outdated.

`npm -w @pc/datapacks run data:fake52` builds a made-up candidate to rehearse this. It is clearly named, and `apps/web/src/swap.test.ts` checks it.

For the EU Annexes, rerun `npm run data:annexes` against the newest consolidated text; the build fails if the parsed counts differ from an independent scan.

## Known limitations

The same list is in the app (tab 10). In short: no CMR or other CLP check; no law outside Annexes II to VI and Annex III allergens; IFRA Category 4 only; no point-of-departure data and no default exposure; stability, microbiology, packaging, use and the toxicological profile are recorded and drafted from what the owner enters but never assessed, and inhalation modelling, aggregate exposure, endocrine activity and QRA2 are not done; links in the guide and the documents need an internet connection; Dutch label wording is unconfirmed (every Dutch string is marked to be checked); GMP content and the current CPNP screens are not verified; naturals need a supplier composition; data lives only in the browser unless exported; tested in Chrome and Edge 155 on Windows 11 only.

## Open questions

Maintained in `docs/rules.md` section 15. The ones that block signing are for the assessor: the range and worst-case rules, the 90 % coverage threshold, the daily amount of use, the rounding rule, the CMR check, the Dutch label strings and the NVWA position.

## Development notes

- Windows shell: large heredocs with apostrophes break in Git Bash; write files with an editor tool.
- EUR-Lex blocks scripted fetches; use the Publications Office cellar URL with an `Accept: application/xhtml+xml` header (see `docs/rules.md` section 2).
- Dev dependencies carry known audit findings (vite, vitest, exceljs through uuid); none is in the shipped page. See `CHANGELOG.md`.
