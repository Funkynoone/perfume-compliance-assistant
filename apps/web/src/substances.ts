import { isValidCas, normaliseName, type AllergenEntry, type EuAnnexEntry, type IfraStandard, type NcsRecord, type SchiffBase, type SubstanceEntry } from '@pc/engine';
import type { Packs } from './analysis';

/** Read-only look-up across the loaded packs. No RIFM and no OpenFoodTox data. */

export interface PackRef { pack: string; version: string; source: string }

export interface SubstanceHit { key: string; title: string; cas: string[]; matched: string; sources: string[] }

export interface SubstancePage {
  key: string;
  title: string;
  cas: string[];
  names: string[];
  ec: string[];
  dictionary: { entry: SubstanceEntry; ref: PackRef }[];
  ifra: { std: IfraStandard; types: string; limit: string; ref: PackRef }[];
  allergens: { entry: AllergenEntry & { ref?: string }; ref: PackRef; leaveOn: number; rinseOff: number }[];
  annex: { entry: EuAnnexEntry; ref: PackRef }[];
  ncsSelf: { rec: NcsRecord; ref: PackRef }[];
  ncsConstituentOf: { natural: string; percent: number; ref: PackRef }[];
  schiff: { row: SchiffBase; role: 'base' | 'aldehyde'; ref: PackRef }[];
}

const clean = (s: string) => s.replace(/[;\s]+$/, '');
const pctText = (x: number | undefined) => (x === undefined ? 'no Category 4 limit (see the standard)' : `${+(x * 100).toPrecision(5)} %`);

/** Everything the packs say about a CAS number or a dictionary entry or a natural. */
export function substancePage(packs: Packs, key: string): SubstancePage {
  const isCas = key.startsWith('cas:');
  const cas = isCas ? key.slice(4) : '';
  const entryId = key.startsWith('entry:') ? key.slice(6) : '';
  const natural = key.startsWith('ncs:') ? key.slice(4) : '';

  const dict = packs.substances.records.filter((e) => (isCas ? e.cas === cas || e.relatedCas.includes(cas) : e.id === entryId));
  const casSet = new Set<string>(isCas ? [cas] : dict.flatMap((e) => [...(e.cas ? [e.cas] : []), ...e.relatedCas]));
  const ncsSelf = packs.ncs?.ncs.filter((r) => (natural ? r.name === natural : [...r.principalCas, ...r.otherCas].some((c) => casSet.has(c)))) ?? [];
  if (natural) ncsSelf.forEach((r) => [...r.principalCas, ...r.otherCas].forEach((c) => casSet.add(c)));
  const has = (cs: string[]) => cs.some((c) => casSet.has(c));

  const ifraRef: PackRef = { pack: 'IFRA Standards, Category 4', version: `51st Amendment, pack ${packs.ifra.version}`, source: 'IFRA Standards Overview (XLSX)' };
  const ifra = packs.ifra.records.filter((s) => has(s.cas)).map((std) => ({ std, types: std.kinds.join(' + '), limit: std.cat4Limit !== undefined ? pctText(std.cat4Limit) : std.review ?? pctText(undefined), ref: ifraRef }));
  const allergens = packs.allergens.records.filter((e) => has(e.cas)).map((entry) => ({ entry, ref: { pack: 'Fragrance allergens, Regulation (EU) 2023/1545 (Annex III of 1223/2009)', version: packs.allergens.version, source: 'Regulation (EC) No 1223/2009 consolidated' }, leaveOn: packs.allergens.leaveOnThreshold, rinseOff: packs.allergens.rinseOffThreshold ?? 0.0001 }));
  const annexRef: PackRef = { pack: 'EU Annexes II to VI of Regulation (EC) No 1223/2009', version: `${packs.annexes.version}`, source: `CELEX ${packs.annexes.celex}` };
  const annex = packs.annexes.records.filter((e) => has(e.cas)).map((entry) => ({ entry, ref: annexRef }));
  const ncsRef: PackRef = { pack: 'IFRA Annex on contributions from other sources', version: packs.ncs?.version ?? 'n/a', source: 'IFRA, Annex on contributions from other sources (XLSX)' };
  const ncsConstituentOf = (packs.ncs?.ncs ?? []).flatMap((r) => r.constituents.filter((c) => casSet.has(c.cas)).map((c) => ({ natural: r.name, percent: c.percent, ref: ncsRef })));
  const schiff = (packs.ncs?.schiff ?? []).flatMap((row) => [
    ...(row.schiffBaseCas.some((c) => casSet.has(c)) ? [{ row, role: 'base' as const, ref: ncsRef }] : []),
    ...(row.aldehydeCas.some((c) => casSet.has(c)) ? [{ row, role: 'aldehyde' as const, ref: ncsRef }] : []),
  ]);

  const names = [...new Set([
    ...dict.flatMap((e) => [e.canonical, ...e.names]), ...ifra.flatMap((x) => [x.std.title, ...(x.std.synonyms ?? [])]), ...allergens.map((x) => x.entry.inci),
    ...annex.flatMap((x) => [...x.entry.inci, ...x.entry.names].map(clean)), ...ncsSelf.map((r) => r.name),
  ].filter(Boolean).map(clean))];
  const ec = [...new Set([...dict.flatMap((e) => e.ec ?? []), ...annex.flatMap((x) => x.entry.ec)])];
  const dictRef: PackRef = { pack: 'Substance dictionary (names to CAS)', version: packs.substances.version, source: 'official lists, PubChem, supplier documents' };
  return {
    key, cas: [...casSet], names, ec,
    title: dict[0]?.canonical ?? ncsSelf[0]?.name ?? ifra[0]?.std.title ?? annex[0]?.entry.names[0] ?? allergens[0]?.entry.inci ?? (cas || key),
    dictionary: dict.map((entry) => ({ entry, ref: dictRef })), ifra, allergens, annex, ncsSelf: ncsSelf.map((rec) => ({ rec, ref: ncsRef })), ncsConstituentOf, schiff,
  };
}

/**
 * Search by name, alias or CAS across the dictionary, IFRA 51, the allergen list, the NCS and Schiff annex and Annexes II to VI.
 * Results are one per substance: by CAS where there is one, by dictionary entry or natural otherwise.
 */
export function searchSubstances(packs: Packs, query: string, limit = 40): SubstanceHit[] {
  const q = query.trim();
  if (q.length < 2) return [];
  const nq = normaliseName(q);
  const casQ = /^\d{2,7}-\d{2}-\d$/.test(q) ? q : '';
  const hits = new Map<string, SubstanceHit>();
  const add = (key: string, title: string, cas: string[], matched: string, source: string) => {
    const h = hits.get(key);
    if (h) { if (!h.sources.includes(source)) h.sources.push(source); return; }
    hits.set(key, { key, title, cas, matched, sources: [source] });
  };
  const nameHit = (n: string) => { const x = normaliseName(n); return x === nq || x.startsWith(nq) || (nq.length >= 3 && x.includes(nq)); };
  const casKey = (c: string) => `cas:${c}`;
  const partial = !casQ && /^[\d-]+$/.test(q);

  for (const e of packs.substances.records) {
    const m = casQ ? [e.cas, ...e.relatedCas].includes(casQ) : partial ? [e.cas ?? '', ...e.relatedCas].some((c) => c.startsWith(q)) : [e.canonical, ...e.names].find(nameHit);
    if (!m) continue;
    const key = e.cas ? casKey(e.cas) : `entry:${e.id}`;
    add(key, e.canonical, e.cas ? [e.cas] : [], typeof m === 'string' ? m : q, 'dictionary');
  }
  for (const s of packs.ifra.records) {
    const m = casQ ? s.cas.includes(casQ) : partial ? s.cas.some((c) => c.startsWith(q)) : [s.title, ...(s.synonyms ?? [])].find(nameHit);
    if (!m) continue;
    const c = casQ || (partial ? s.cas.find((x) => x.startsWith(q))! : s.cas[0]);
    add(c ? casKey(c) : `cas:${s.id}`, s.title, c ? [c] : [], typeof m === 'string' ? m : q, 'IFRA 51');
  }
  for (const e of packs.allergens.records) {
    const m = casQ ? e.cas.includes(casQ) : partial ? e.cas.some((c) => c.startsWith(q)) : nameHit(e.inci) ? e.inci : '';
    if (!m) continue;
    const c = casQ || (partial ? e.cas.find((x) => x.startsWith(q))! : e.cas[0]);
    add(c ? casKey(c) : `cas:${e.entry}`, e.inci, c ? [c] : [], typeof m === 'string' ? m : q, 'allergen list');
  }
  for (const r of packs.annexes.records) {
    const m = casQ ? r.cas.includes(casQ) : partial ? r.cas.some((c) => c.startsWith(q)) : [...r.names, ...r.inci].find(nameHit);
    if (!m || !r.cas.length) continue;
    const c = casQ || (partial ? r.cas.find((x) => x.startsWith(q))! : r.cas[0]);
    add(casKey(c), clean(r.names[0] ?? r.inci[0] ?? c), [c], typeof m === 'string' ? clean(m) : q, `Annex ${r.annex}`);
  }
  for (const r of packs.ncs?.ncs ?? []) {
    const all = [...r.principalCas, ...r.otherCas];
    const m = casQ ? all.includes(casQ) : partial ? all.some((c) => c.startsWith(q)) : nameHit(r.name) || nameHit(r.botanical) ? r.name : '';
    if (!m) continue;
    add(`ncs:${r.name}`, r.name, r.principalCas, typeof m === 'string' ? m : q, 'NCS annex');
  }
  for (const s of packs.ncs?.schiff ?? []) {
    const m = casQ ? [...s.schiffBaseCas, ...s.aldehydeCas].includes(casQ) : partial ? [...s.schiffBaseCas, ...s.aldehydeCas].some((c) => c.startsWith(q)) : nameHit(s.schiffBase) ? s.schiffBase : '';
    if (!m) continue;
    const c = casQ || s.schiffBaseCas[0];
    if (c) add(casKey(c), s.schiffBase, [c], typeof m === 'string' ? m : q, 'Schiff bases');
  }
  // a validated CAS that no pack knows still gets a page saying so
  if (casQ && isValidCas(casQ) && !hits.has(casKey(casQ))) hits.set(casKey(casQ), { key: casKey(casQ), title: casQ, cas: [casQ], matched: casQ, sources: [] });
  const rank = (h: SubstanceHit) => (normaliseName(h.matched) === nq || h.cas.includes(q) ? 0 : 1);
  return [...hits.values()].sort((a, b) => rank(a) - rank(b) || b.sources.length - a.sources.length || a.title.localeCompare(b.title)).slice(0, limit);
}
