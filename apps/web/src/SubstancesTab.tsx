import { useMemo, useState } from 'react';
import type { Packs } from './analysis';
import { AddToFormula } from './AddToFormula';
import { searchSubstances, substancePage, type PackRef } from './substances';

const pc = (x: number) => `${+(x * 100).toPrecision(5)} %`;
const Ref = ({ r }: { r: PackRef }) => <span className="muted">{r.pack}, {r.version}</span>;
const ANNEX_TYPE: Record<string, string> = { II: 'Prohibition (Annex II)', III: 'Restriction (Annex III)', IV: 'Colourants allowed with conditions (Annex IV)', V: 'Preservatives allowed with conditions (Annex V)', VI: 'UV filters allowed with conditions (Annex VI)' };

/** Read-only look-up of one substance across the loaded packs. */
export function SubstancesTab({ packs, addLine }: { packs: Packs | null; addLine: (name: string, dilutionPercent: number, weightG: number) => void }) {
  const [q, setQ] = useState('');
  const [key, setKey] = useState<string | null>(null);
  const hits = useMemo(() => (packs ? searchSubstances(packs, q) : []), [packs, q]);
  const page = useMemo(() => (packs && key ? substancePage(packs, key) : null), [packs, key]);
  if (!packs) return <p>Data packs not loaded.</p>;
  return (
    <>
      <h2>Substance browser</h2>
      <p className="muted">Read-only look-up of what the loaded packs say about a substance: the substance dictionary, IFRA 51st Amendment (Category 4), the Annex III allergens, the IFRA annex on naturals and Schiff bases, and Annexes II to VI of Regulation (EC) No 1223/2009. It holds no RIFM and no OpenFoodTox data. Search by name, alias or CAS number.</p>
      <label className="f">Search
        <input value={q} onChange={(e) => { setQ(e.target.value); setKey(null); }} placeholder="for example isoeugenol, 97-54-1, litsea cubeba" aria-label="Search substances" />
      </label>
      {!page && q.trim().length >= 2 && hits.length === 0 && <p>No substance found in the loaded packs. That does not mean it has no limit elsewhere.</p>}
      {!page && hits.length > 0 && (
        <table>
          <caption className="sr">Search results</caption>
          <thead><tr><th>Substance</th><th>CAS</th><th>Found by</th><th>In</th></tr></thead>
          <tbody>
            {hits.map((h) => (
              <tr key={h.key}>
                <td><button className="btn sec" onClick={() => setKey(h.key)}>{h.title}</button></td>
                <td>{h.cas.join(', ') || '–'}</td><td>{h.matched}</td><td>{h.sources.join(', ') || 'no pack'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {page && (
        <article aria-label={`Substance ${page.title}`}>
          <div className="row"><button className="btn sec" onClick={() => setKey(null)}>Back to the results</button></div>
          <h3 style={{ margin: '8px 0 2px' }}>{page.title}</h3>
          <p className="muted">CAS {page.cas.join(', ') || 'none (natural or mixture)'}{page.ec.length ? ` · EC ${page.ec.join(', ')}` : ''}</p>
          {page.names.length > 0 && <p className="muted">Also known as: {page.names.slice(0, 12).join('; ')}{page.names.length > 12 ? `; and ${page.names.length - 12} more` : ''}</p>}
          <AddToFormula name={page.dictionary[0]?.entry.canonical ?? page.title} onAdd={addLine} />

          <h3>Limits that apply</h3>
          {page.ifra.length + page.allergens.length + page.annex.length + page.ncsConstituentOf.length + page.schiff.length === 0
            ? <p>None of the loaded packs lists this substance. That is not a statement that it is unrestricted.</p>
            : (
              <ul>
                {page.ifra.map((x) => <li key={x.std.id}><b>IFRA {x.std.id.replace('IFRA_STD_', 'STD ')}, {x.types}:</b> {x.std.title}. Category 4: {x.limit}. <Ref r={x.ref} /></li>)}
                {page.annex.map((x) => <li key={`${x.entry.annex}${x.entry.ref}`}><b>EU Annex {x.entry.annex} entry {x.entry.ref}, {ANNEX_TYPE[x.entry.annex]}:</b> {x.entry.maxConcentrations.length ? `maximum concentration ${x.entry.maxConcentrations.join(' ')}` : 'no maximum concentration column'}. <Ref r={x.ref} /></li>)}
                {page.allergens.map((x) => <li key={x.entry.entry}><b>Allergen, Annex III entry {x.entry.entry}:</b> named "{x.entry.inci}" in the ingredient list above {pc(x.leaveOn)} in leave-on and {pc(x.rinseOff)} in rinse-off products. <Ref r={x.ref} /></li>)}
                {page.schiff.map((x, i) => <li key={i}><b>Schiff base (IFRA Guidance 1.1):</b> {x.role === 'base' ? `${x.row.schiffBase} counts as its aldehyde ${x.row.aldehyde} at ${x.row.percent} %` : `${x.row.aldehyde} also arises from the Schiff base ${x.row.schiffBase} at ${x.row.percent} %`}. <Ref r={x.ref} /></li>)}
                {page.ncsConstituentOf.length > 0 && <li><b>Typical constituent of naturals (IFRA annex):</b> {page.ncsConstituentOf.slice(0, 8).map((c) => `${c.natural} ${c.percent} %`).join('; ')}{page.ncsConstituentOf.length > 8 ? `; and ${page.ncsConstituentOf.length - 8} more` : ''}. <Ref r={page.ncsConstituentOf[0].ref} /></li>}
              </ul>
            )}

          {page.ifra.length > 0 && (
            <>
              <h3>IFRA standards</h3>
              <table><thead><tr><th>Standard</th><th>Type</th><th>Category 4</th><th>CAS covered</th><th>Source</th></tr></thead>
                <tbody>{page.ifra.map((x) => <tr key={x.std.id}><td>{x.std.id.replace('IFRA_STD_', '')} {x.std.title}</td><td>{x.types}</td><td>{x.limit}</td><td>{x.std.cas.join(', ')}</td><td>{x.std.provenance}; <Ref r={x.ref} /></td></tr>)}</tbody></table>
            </>
          )}
          {page.annex.length > 0 && (
            <>
              <h3>EU Annexes II to VI</h3>
              <table><thead><tr><th>Entry</th><th>Type</th><th>Product type, body parts</th><th>Maximum concentration</th><th>Other</th><th>Wording of conditions and warnings</th></tr></thead>
                <tbody>{page.annex.map((x) => <tr key={`${x.entry.annex}${x.entry.ref}`}><td>Annex {x.entry.annex} {x.entry.ref}<div className="muted">{x.ref.version}</div></td><td>{ANNEX_TYPE[x.entry.annex]}</td><td>{x.entry.productTypes.join(' ')}</td><td>{x.entry.maxConcentrations.join(' ')}</td><td>{x.entry.other.join(' ')}</td><td>{x.entry.wording.join(' ')}</td></tr>)}</tbody></table>
            </>
          )}
          {page.ncsSelf.map((x) => (
            <section key={x.rec.name}>
              <h3>Natural in the IFRA annex: {x.rec.name}</h3>
              <p className="muted">{x.rec.botanical} · {x.rec.category} · typical levels of IFRA-restricted constituents only, not a composition. <Ref r={x.ref} /></p>
              <table><thead><tr><th>Constituent</th><th>CAS</th><th className="num">Typical %</th></tr></thead>
                <tbody>{x.rec.constituents.map((c, i) => <tr key={i}><td>{c.name}</td><td>{c.cas}</td><td className="num">{c.percent}</td></tr>)}</tbody></table>
            </section>
          ))}
          {page.dictionary.length > 0 && (
            <>
              <h3>Substance dictionary</h3>
              <table><thead><tr><th>Entry</th><th>Status</th><th>Sources</th><th>Note</th></tr></thead>
                <tbody>{page.dictionary.map((x) => <tr key={x.entry.id}><td>{x.entry.canonical}</td><td>{x.entry.status}</td><td>{x.entry.sources.join('; ')}</td><td>{[x.entry.limitsNote, x.entry.note].filter(Boolean).join(' ')}<div className="muted"><Ref r={x.ref} /></div></td></tr>)}</tbody></table>
            </>
          )}
        </article>
      )}
    </>
  );
}
