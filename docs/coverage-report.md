# Coverage report: OpenFoodTox v6 (Phase 0, plan 4.8 test)

Run 17 Oct 2026 by `scripts/coverage_oft.py` against Zenodo record 8120114 (SubstanceCharacterisation and ReferencePoints sheets).
Fixture CAS numbers are from memory [U]; confirm from supplier SDS. Trade-name materials (Romandolide, Applelide, Pamplefleur, Clearwood, Herbanate, Stemone, Jasmolactone, Pharaone, Ambrostar, Cassis base, Vertofix) and naturals have no CAS and were not tested.

Licence: CC BY-ND 4.0 (Zenodo metadata). NoDerivatives rules out shipping a reworked pack. Decision: do not embed; link only and let the assessor type a cited value.

Candidate PoD filter: study Human health, endpoint NOAEL/LOAEL/BMDL, unit mg/kg bw/day, repeated-dose test type, oral or dermal route.

| Material | CAS [U] | In OFT | Reference points | Human-health NOAEL-type, mg/kg bw/d, oral/dermal | Example |
|---|---|---|---|---|---|
| Hedione | 24851-98-7 | yes | 9 | 6 | NOAEL 100 mg/kg bw/day (Rat, oral: feed, 90d, EFSA AFC 2009) |
| OTNE (Iso E Super) | 54464-57-2 | no | 0 | 0 |  |
| Helional | 1205-17-0 | no | 0 | 0 |  |
| Coumarin | 91-64-5 | yes | 2 | 0 |  |
| Isoeugenol | 97-54-1 | yes | 3 | 0 |  |
| Damascenone | 23696-85-7 | yes | 0 | 0 |  |
| Cashmeran | 33704-61-9 | no | 0 | 0 |  |
| Geraniol | 106-24-1 | yes | 11 | 0 |  |
| Hexyl salicylate | 6259-76-3 | yes | 1 | 1 | NOAEL 5 mg/kg bw/day (Rat, oral: unspecified, 91d, EFSA FEEDAP 2012) |
| alpha-Isomethyl ionone | 127-51-5 | yes | 0 | 0 |  |
| Linalool | 78-70-6 | yes | 7 | 0 |  |
| Ambroxan | 6790-58-5 | no | 0 | 0 |  |
| Tonalid | 1506-02-1 | no | 0 | 0 |  |
| Ethyl vanillin | 121-32-4 | yes | 1 | 0 |  |
| Ethyl maltol | 4940-11-8 | yes | 3 | 0 |  |
| Heliotropin | 120-57-0 | yes | 1 | 0 |  |
| Geranyl acetate | 105-87-3 | yes | 1 | 0 |  |
| Neryl acetate | 141-12-8 | yes | 1 | 0 |  |
| Linalyl acetate | 115-95-7 | yes | 1 | 0 |  |
| Ethylene brassylate | 105-95-3 | no | 0 | 0 |  |
| Melonal | 106-72-9 | yes | 1 | 0 |  |
| Dihydromyrcenol | 18479-58-8 | yes | 0 | 0 |  |
| Fructone | 6413-10-1 | no | 0 | 0 |  |
| Ethyl butyrate | 105-54-4 | yes | 1 | 0 |  |
| Hexyl acetate | 142-92-7 | yes | 1 | 0 |  |
| cis-3-Hexenol | 928-96-1 | yes | 1 | 0 |  |
| cis-3-Hexenyl salicylate | 65405-77-8 | yes | 0 | 0 |  |
| gamma-Undecalactone | 104-67-6 | yes | 1 | 1 | NOAEL 112 mg/kg bw/day (Rat, oral: gavage, 730d, EFSA FEEDAP 2012) |
| gamma-Octalactone | 104-50-7 | yes | 1 | 1 | NOAEL 112 mg/kg bw/day (Rat, oral: gavage, 730d, EFSA FEEDAP 2012) |
| DMBCA | 151-05-3 | yes | 0 | 0 |  |
| Styralyl acetate | 93-92-5 | yes | 3 | 0 |  |
| Nootkatone | 4674-50-4 | yes | 3 | 0 |  |
| Raspberry ketone | 5471-51-2 | yes | 7 | 0 |  |
| Ambrettolide | 28645-51-4 | yes | 0 | 0 |  |
| Florol | 63500-71-0 | no | 0 | 0 |  |

In OpenFoodTox: 27/35; with candidate repeated-dose PoD: 4/35


Reading: 27 of 35 tested CAS are in the database but only 4 have a candidate PoD (Hedione, hexyl salicylate, gamma-undecalactone, gamma-octalactone). Coumarin has a chronic dog NOAEL of 10 mg/kg bw/day (EFSA AFC) but route "Not reported", so the filter dropped it. These are EFSA feed and flavour outputs, not cosmetic dermal PoDs, and some are low (hexyl salicylate NOAEL 5), so the assessor must judge each. Expect most PoDs to come from RIFM, ECHA or SCCS by hand.
Not tested: ToxValDB (not downloaded), ECHA REACH (terms not read), RIFM (no extraction by policy).
