# Development notes

Moved out of the README to keep it short. See the [README](../README.md) for the overview.

## Commands

```bash
npm install
npm run web            # dev server on http://localhost:5173
npm test               # engine and data pack tests
npm -w @pc/web test    # web tests
npm run lint           # ESLint, including accessibility rules
npm run package        # builds release/PerfumeCompliance-Windows-<date>.zip
npm run test:e2e       # Edge and Chrome smoke test of the packaged page
npm run docs:samples   # regenerate the sample documents in docs/samples
npm run links:check    # development only: requests every link of the stages guide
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
