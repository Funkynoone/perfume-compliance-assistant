import type { AllergenEntry, EuAnnexEntry, IfraStandard, MaterialType, SubstanceEntry } from '@pc/engine';

export interface AliasRow {
  names: string[];
  type: MaterialType;
  cas: string[];
  canonical?: string;
  status: string;
  source: string;
  pubchemOtherCas?: string[];
  verifiedOn?: string;
  /** date the CAS was read from a public page or the owner's supplier; not a verification */
  retrievedOn?: string;
  note?: string;
}

const NATURAL_RE = /\b(oil|oils|extract|extracts|absolute|resinoid|concrete|balsam|resin|tincture|distillate|essential)\b/i;
const cleanSyn = (s: string) => s.replace(/\s*\((commercial name|trade name)\)\s*$/i, '').trim();
const usableSyn = (s: string) => s.length > 1 && !/:$/.test(s) && !/^\d{2,7}-\d{2}-\d$/.test(s);

/** Build the substance dictionary from the loaded packs plus the verified alias rows. */
export function buildSubstances(ifra: IfraStandard[], allergens: AllergenEntry[], annexes: EuAnnexEntry[], aliases: AliasRow[]): SubstanceEntry[] {
  const entries = new Map<string, SubstanceEntry>(); // key: main CAS or name key
  const upsert = (e: SubstanceEntry) => {
    const key = e.cas ?? `name:${e.canonical.toLowerCase()}`;
    const prev = entries.get(key);
    if (!prev) { entries.set(key, e); return; }
    prev.names = [...new Set([...prev.names, e.canonical, ...e.names])];
    prev.ec = [...new Set([...(prev.ec ?? []), ...(e.ec ?? [])])];
    prev.relatedCas = [...new Set([...prev.relatedCas, ...e.relatedCas])].filter((c) => c !== prev.cas);
    prev.sources = [...new Set([...prev.sources, ...e.sources])];
    if (e.note && !prev.note?.includes(e.note)) prev.note = [prev.note, e.note].filter(Boolean).join(' ');
    const rank: Record<string, number> = { 'supplier-document': 5, 'owner-stated': 4, 'verified-pubchem': 3, 'public-web-source': 3, 'official-list': 2, 'pubchem-name-match': 1 };
    if ((rank[e.status] ?? 0) > (rank[prev.status] ?? 0)) prev.status = e.status;
  };

  for (const s of ifra) {
    upsert({
      id: s.cas[0] ?? s.id,
      canonical: s.title,
      cas: s.cas[0] ?? null,
      relatedCas: s.cas.slice(1),
      names: (s.synonyms ?? []).map(cleanSyn).filter(usableSyn),
      type: NATURAL_RE.test(s.title) ? 'natural' : 'single',
      status: 'official-list',
      sources: [`${s.id} (${s.provenance})`],
    });
  }
  for (const a of allergens) {
    upsert({
      id: a.cas[0] ?? `annex3-${a.entry}`,
      canonical: a.inci,
      cas: a.cas[0] ?? null,
      relatedCas: a.cas.slice(1),
      names: [],
      type: NATURAL_RE.test(a.inci) ? 'natural' : 'single',
      status: 'official-list',
      sources: [`Regulation (EC) 1223/2009 Annex III entry ${a.entry}`],
    });
  }
  for (const x of annexes) {
    if (x.blank || !x.cas.length) continue;
    const label = `Regulation (EC) 1223/2009 Annex ${x.annex} entry ${x.ref}`;
    upsert({
      id: x.cas[0],
      canonical: x.inci[0] ?? x.names[0] ?? x.cas[0],
      cas: x.cas[0],
      relatedCas: x.cas.slice(1),
      names: [...x.inci, ...x.names].filter((n) => n.length > 2 && n.length < 120),
      ec: x.ec,
      type: NATURAL_RE.test([...x.inci, ...x.names].join(' ')) ? 'natural' : 'single',
      status: 'official-list',
      sources: [label],
    });
  }
  for (const r of aliases) {
    const main = r.cas[0] ?? null;
    upsert({
      id: main ?? `alias:${r.names[0].toLowerCase()}`,
      canonical: r.canonical ?? r.names[0],
      cas: main,
      relatedCas: r.cas.slice(1),
      names: r.names,
      type: r.type,
      status: r.status,
      sources: [r.source],
      note: r.note,
    });
    // the curated alias knows the trade product is not a pure molecule (e.g. Vertofix): that outranks the molecule's list entry
    if (r.type !== 'single') {
      const e = entries.get(main ?? `name:${(r.canonical ?? r.names[0]).toLowerCase()}`);
      if (e) e.type = r.type;
    }
  }

  // an alias that points at a CAS covered by a group entry (e.g. Isoraldeine 95 inside IFRA 063) also lists the group
  const list = [...entries.values()];
  const all = [...ifra];
  for (const e of list) {
    if (!e.cas) continue;
    const notes: string[] = [];
    for (const s of all.filter((x) => x.cas.includes(e.cas!))) {
      const others = s.cas.filter((c) => c !== e.cas);
      notes.push(`${s.id.replace('IFRA_STD_', 'IFRA ')} ${s.title}${others.length ? ` applies to the whole group: ${others.join(', ')}` : ''}${s.cat4Limit !== undefined ? ` (Category 4 ${+(s.cat4Limit * 100).toPrecision(5)} %)` : ''}`);
    }
    for (const x of annexes.filter((y) => !y.blank && y.cas.includes(e.cas!))) notes.push(`EU Annex ${x.annex} entry ${x.ref}${x.maxConcentrations.length ? ` (maximum concentration: ${x.maxConcentrations.join(' | ')})` : x.annex === 'II' ? ' (prohibited)' : ''}`);
    for (const a of allergens.filter((x) => x.cas.includes(e.cas!))) notes.push(`allergen entry ${a.entry} (declare above 0.001 %)`);
    if (notes.length) e.limitsNote = notes.join('; ');
  }
  return list;
}
