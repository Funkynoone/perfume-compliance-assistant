# Perfume Compliance Assistant

A local, offline web app that helps a safety assessor create and organise the Product Information File (PIF) and safety report
for a fine fragrance sold in the EU. The perfumer enters the formula and supplier data. The assessor reviews, adds the assessment
and signs. **The software never concludes and never signs.** Every document it produces is a DRAFT.

> **How this was built.** I am a perfumer, not a software engineer. The code was written by Claude Code (an AI coding agent)
> from my specifications. I designed the workflow around my safety assessor's needs, reviewed the outputs and sent corrections back.
> My safety assessor has been through the tool and its outputs. It does not replace an assessor's own review and sign-off.
> Sample documents in `docs/samples` use a test formula, not a real product.

## What it does

- Matches pasted formula lines (material, dilution, weight) to CAS numbers.
- Checks them against IFRA 51st Amendment (Category 4), Annexes II to VI of Regulation (EC) No 1223/2009 (2,388 entries) and the Annex III fragrance allergens.
- Handles naturals and mixtures with ranges (worst case at the maximum, label list at the typical value).
- Tracks supplier documents and writes request emails per supplier.
- Computes margins of safety once the assessor enters the data. Supports what-if reformulation and formula versions, and flags reports as outdated when data changes.
- Guides the assessor and the perfumer through every stage of the safety file, from preparation to maintenance, in order, with the rule, the evidence, who does it and a link to the source.
- Drafts nine documents as Word and PDF, in English and Dutch: CPSR Part A and B, IFRA summary, allergen and label pack, PIF index, CPNP data sheet, supplier tracker, assessor review record and stages checklist.

## Why it is useful

Selling a perfume in the EU needs a safety report and a product information file. Checking every ingredient against several
regulations and assembling the documents is slow, repetitive work. The tool keeps the whole file organised in one place, does
the checking and drafting consistently and shows its sources, so the assessor can spend the time on judgement.

## Built with

TypeScript and React in an npm workspace: `packages/engine` (rules and calculations, no UI, no network),
`packages/datapacks` (importers that build data packs from primary sources) and `apps/web` (the app).
404 automated tests. Rules built in: no invented numbers or citations, no language model in the calculation path,
no telemetry, anything not checked shows as "not checked", never as a pass.

## Run it

```bash
npm install
npm run web      # dev server on http://localhost:5173
npm test         # engine and data pack tests
npm run lint
```

The app needs the source data packs, which are not in this repository (see below). More commands, the data update
process and the layout are in [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md).

## Status

Feature complete for the planned phases, as of October 2026. Checked by my safety assessor. Dutch strings are unchecked by a
native speaker. The manufacturing description, the GMP statement and proof of effect are checklist items only, with templates in the PIF index and no entry fields. Read the known limitations in [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md#known-limitations) before relying on any result.

## Not included

The downloaded source data (IFRA Standards overview, the consolidated EU regulation text, SCCS and other primary documents)
and the data packs built from them, because they are not mine to redistribute. The Windows release package is also not included.
