import { useState } from 'react';
import type { Analysis, Packs, Project } from './analysis';
import { ifraStatus } from './report';

const pct = (x: number, d = 4) => `${(x * 100).toFixed(d)} %`;

export function statusTag(s: string) {
  if (s === 'fail' || s === 'present-prohibited') return <span className="tag fail">{s === 'fail' ? 'FAIL' : 'PROHIBITED PRESENT'}</span>;
  if (s === 'pass') return <span className="tag ok">PASS</span>;
  if (s === 'justified') return <span className="tag warn">JUSTIFIED BY ASSESSOR</span>;
  if (s === 'needs-decision') return <span className="tag warn">NEEDS ASSESSOR DECISION</span>;
  if (s === 'not-expected-check') return <span className="tag warn">NOT EXPECTED IN A PERFUME, CHECK</span>;
  if (s === 'label-only') return <span className="tag ok">LABEL ONLY</span>;
  return <span className="tag warn">{s === 'needs-review' ? 'READ STANDARD' : 'SPEC: CHECK CERTIFICATE'}</span>;
}

const Prov = () => <div><span className="tag warn">PROVISIONAL IDENTITY</span></div>;
export const Unver = () => <div><span className="tag warn">CAS UNVERIFIED</span></div>;

function Stricter({ s }: { s?: 'eu' | 'ifra' | 'same' }) {
  if (!s) return null;
  return <div><span className={`tag ${s === 'eu' ? 'fail' : 'ok'}`}>{s === 'eu' ? 'EU LAW STRICTER' : s === 'ifra' ? 'IFRA STRICTER' : 'SAME LIMIT'}</span></div>;
}

function JustifyBox({ k, project, update }: { k: string; project: Project; update: (p: Partial<Project>) => void }) {
  const [text, setText] = useState(project.annexJustifications[k] ?? '');
  return (
    <div>
      <label className="f">Assessor justification (for example a trace or an impurity; stays visible in every document)
        <textarea style={{ minHeight: 50 }} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="row">
        <button className="btn" onClick={() => update({ annexJustifications: { ...project.annexJustifications, [k]: text.trim() } })} disabled={!text.trim()}>Record justification</button>
        {project.annexJustifications[k] && <button className="btn sec" onClick={() => { const { [k]: _gone, ...rest } = project.annexJustifications; update({ annexJustifications: rest }); setText(''); }}>Remove justification</button>}
      </div>
    </div>
  );
}

export function ResultsTab({ analysis: a, packs, project, update }: { analysis: Analysis; packs: Packs; project: Project; update: (p: Partial<Project>) => void }) {
  const fails = a.ifra.filter((r) => r.status === 'fail' || r.status === 'present-prohibited').length;
  const euFails = a.annex.filter((f) => f.status === 'fail');
  const decisions = a.annex.filter((f) => f.status === 'needs-decision').length;
  const unexpected = a.annex.filter((f) => f.status === 'not-expected-check').length;
  const declare = a.allergens.filter((r) => r.declare);
  const shown = a.annex.filter((f) => f.status !== 'label-only');
  if (a.lines.length === 0) return <p>Paste a formula first.</p>;
  return (
    <>
      <h2>Summary for {project.name}</h2>
      <div className="cards">
        <div className="card">IFRA Cat 4 failures<b>{fails}</b></div>
        <div className="card">EU Annex failures<b>{euFails.length}</b></div>
        <div className="card">Annex: assessor decision<b>{decisions}</b></div>
        <div className="card">Allergens to declare<b>{declare.length}</b></div>
        <div className="card">Not checked (identity unknown)<b>{a.notChecked.length}</b></div>
        <div className="card">Constituents unknown<b>{a.constituentsUnknown.length}</b></div>
        <div className="card">Compositions accepted<b>{a.composition.length - a.compositionPending.length} of {a.composition.length}</b></div>
        <div className="card">Identity not confirmed<b>{a.unconfirmedMaterials.length}</b></div>
        <div className="card">CAS unverified<b>{a.unverifiedMaterials.length}</b></div>
      </div>
      <div className={`banner ${a.annexInfo.full ? 'warn' : 'fail'}`} role="status" style={{ borderColor: a.annexInfo.full ? 'var(--ok)' : undefined, background: a.annexInfo.full ? 'var(--ok-bg)' : undefined }}>
        <b>{a.annexInfo.text}</b>
        {!a.annexInfo.full && <div>Some Annex entries could not be imported: results below are partial.</div>}
        {a.annexInfo.cannotCheck.length > 0 && <div>Cannot check against the Annexes (no CAS, or a natural substance without constituents): {a.annexInfo.cannotCheck.join(', ')}</div>}
      </div>
      {a.unconfirmedMaterials.length > 0 && <div className="banner warn"><b>Provisional: identity not confirmed</b> for {a.unconfirmedMaterials.length} material(s). Rows below marked PROVISIONAL IDENTITY rest on an automatic name match. Confirm them in the Formula or Library tab.</div>}
      {euFails.length > 0 && <div className="banner fail" role="alert"><b>Legal limit exceeded or prohibited substance.</b> {euFails.map((f) => (f.annex === 'III' ? `${f.names[0]} ${pct(f.level)} against ${pct(f.cap!)} (Annex III entry ${f.ref})` : `${f.names[0]} is prohibited (Annex II entry ${f.ref})`)).join('; ')}. These limits come from Regulation (EC) No 1223/2009 and apply even if IFRA is satisfied.</div>}
      {fails > 0 && <div className="banner fail" role="alert"><b>IFRA Category 4 limit exceeded</b> for {fails} standard(s), see table.</div>}
      {unexpected > 0 && <div className="banner warn"><b>{unexpected} Annex IV, V or VI substance(s) present</b> (colourants, preservatives, UV filters): not expected in a perfume, check why.</div>}
      {a.unverifiedMaterials.length > 0 && <div className="banner warn"><b>CAS not verified from a supplier document</b> for {a.unverifiedMaterials.length} material(s): {a.unverifiedMaterials.slice(0, 12).join(', ')}{a.unverifiedMaterials.length > 12 ? ', ...' : ''}. Rows that use them are marked CAS UNVERIFIED. Record each in the Supplier documents tab (SDS section 3).</div>}
      {a.typicalLevels.length > 0 && <div className="banner warn"><b>IFRA typical levels in use, not supplier analysis:</b> {a.typicalLevels.join('; ')}. Replace them with the supplier composition when you have it (IFRA Guidance 7.11). They cover only IFRA-restricted constituents.</div>}
      {a.allergensAreMinimums ? (
        <div className="banner warn">
          <b>These results are incomplete. Totals are minimums.</b>
          {a.notChecked.length > 0 && <div>Not checked, no identity or no CAS ({a.notChecked.length}): {a.notChecked.join(', ')}</div>}
          {a.composition.filter((c) => c.state !== 'accepted').map((c) => (
            <div key={c.id}>{c.name}: {c.state === 'none' ? 'no composition entered' : c.state === 'incomplete' ? `incomplete, constituents cover ${(c.coverage.typical * 100).toFixed(1)} % of the weight` : 'composition not accepted'}{c.reasons.length ? ` (${c.reasons.join('; ')})` : ''}</div>
          ))}
        </div>
      ) : a.composition.length > 0 && <div className="banner warn" style={{ borderColor: 'var(--ok)', background: 'var(--ok-bg)' }}><b>Every natural, mixture and base has an accepted composition</b> covering at least {(a.coverageThreshold * 100).toFixed(0)} % of its weight. Limit checks use the maximum of each range; the label list uses the typical value.</div>}

      {a.composition.length > 0 && (
        <>
          <h2>Composition coverage of naturals, mixtures and bases</h2>
          <table><thead><tr><th>Material</th><th>Type</th><th className="num">Constituents listed</th><th className="num">Typical coverage</th><th className="num">Maximum coverage</th><th>State</th></tr></thead>
            <tbody>{a.composition.map((c) => (
              <tr key={c.id}><td>{c.name}</td><td>{c.type}</td><td className="num">{c.coverage.listed}</td><td className="num">{pct(c.coverage.typical, 1)}</td><td className="num">{pct(c.coverage.max, 1)}</td>
                <td>{c.state === 'accepted' ? <span className="tag ok">ACCEPTED</span> : <span className="tag warn">{c.state === 'none' ? 'NO COMPOSITION' : c.state === 'incomplete' ? `INCOMPLETE (under ${(a.coverageThreshold * 100).toFixed(0)} %)` : 'NOT ACCEPTED'}</span>}</td></tr>
            ))}</tbody></table>
        </>
      )}

      <h2>EU law: Annexes II to VI of Regulation (EC) No 1223/2009</h2>
      <p className="muted">Matched by CAS number first (confidence 100 %), then EC number (90 %), then exact normalised name (70 %); never by similar names. Annex III caps are read for a leave-on, non-oral fine fragrance; where the printed scope or conditions cannot be applied automatically the row says "needs assessor decision" and shows the full wording. {a.annex.length - shown.length} label-only entries (no cap) are listed under allergens.</p>
      {shown.length === 0 ? <p>No identified substance appears in an Annex with a limit or prohibition.</p> : shown.map((f) => (
        <details key={f.key} open={f.status !== 'pass'}>
          <summary>
            {statusTag(f.status)} Annex {f.annex} entry {f.ref}: {f.names.slice(0, 2).join(' / ')} <span className="muted">· {pct(f.level)}{f.levelTypical < f.level - 1e-12 ? ` worst case (typical ${pct(f.levelTypical)})` : ''}{f.cap !== undefined ? ` against ${pct(f.cap)}` : ''} · matched by {[...new Set(f.matchedCas.map((h) => h.via))].join('+')} {Math.round(f.confidence * 100)} %{f.group ? ' · group entry' : ''}</span>
            {f.provisional && <> <span className="tag warn">PROVISIONAL IDENTITY</span></>}{f.unverified && <> <span className="tag warn">CAS UNVERIFIED</span></>}
          </summary>
          <p>{f.reason}</p>
          <div className="muted">From: {f.matchedCas.map((h) => `${h.materials.join(' + ')} (CAS ${h.cas}) ${pct(h.level)}`).join('; ')}</div>
          {f.wording.length > 0 && <ul>{f.wording.map((w, i) => <li key={i}>{w}</li>)}</ul>}
          {f.annex === 'II' && <JustifyBox k={f.key} project={project} update={update} />}
        </details>
      ))}

      <h2>IFRA 51st Amendment, Category 4 (fine fragrance)</h2>
      <p className="muted">Internal check, not an IFRA certificate. Only standards with a substance present in the formula are listed. A substance with no standard is not shown as OK. The legal limit column shows the matching EU Annex limit so the stricter of the two is always visible.</p>
      <table><thead><tr><th>Standard</th><th>Type</th><th className="num">Level in product (worst case)</th><th className="num">Typical</th><th className="num">IFRA limit</th><th className="num">Utilisation</th><th>Legal limit (EU Annexes)</th><th>Status</th></tr></thead>
        <tbody>{a.ifra.map((r) => (
          <tr key={r.id}><td title={packs.ifra.records.find((x) => x.id === r.id)?.provenance}>{r.id.replace('IFRA_STD_', '')} {r.title}</td><td>{r.kinds.join(' + ')}</td><td className="num">{pct(r.level)}</td><td className="num">{pct(r.levelTypical)}</td>
            <td className="num">{r.limit !== undefined ? pct(r.limit) : '–'}</td><td className="num">{r.utilisation !== undefined ? `${(r.utilisation * 100).toFixed(1)} %` : '–'}</td>
            <td>{r.legal ? r.legal.text : <span className="muted">none found</span>}<Stricter s={r.stricter} /></td>
            <td>{r.euExceeded ? <span className={`tag ${ifraStatus(r).tone}`}>{ifraStatus(r).text}</span> : statusTag(r.status)}{r.provisional && <Prov />}{r.unverified && <Unver />}{r.specificationChecklist && r.status !== 'checklist-only' && <div className="muted">+ specification: supplier certificate</div>}{(r.status === 'present-prohibited' || r.status === 'justified') && <JustifyBox k={`ifra:${r.id}`} project={project} update={update} />}</td></tr>))}
        </tbody></table>

      <h2>Fragrance allergens (Regulation (EU) 2023/1545, Annex III), leave-on threshold 0.001 %</h2>
      <p className="muted">{a.allergensAreMinimums ? 'Levels are minimums: some materials are unidentified or have no accepted composition. ' : ''}The label list uses the typical value; the worst case uses the maximum of each range. Group entries are declared once under the group name.</p>
      <table><thead><tr><th>Declare as (INCI)</th><th className="num">Typical (label list)</th><th className="num">Worst case (maximum)</th><th>Declare?</th><th>Legal limit</th><th>From</th></tr></thead>
        <tbody>{a.allergens.map((r) => (
          <tr key={r.entry}><td>{r.inci} <span className="muted">(entry {r.entry})</span></td><td className="num">{pct(r.level)}</td><td className="num">{pct(r.levelMax)}</td>
            <td>{r.declare ? <span className="tag warn">DECLARE</span> : <span className="tag ok">BELOW THRESHOLD</span>}{!r.declare && r.declareWorstCase && <div><span className="tag warn">DECLARE IF WORST CASE</span></div>}{r.provisional && <Prov />}{r.unverified && <Unver />}</td>
            <td>{r.legal ? r.legal.text : <span className="muted">none found</span>}{r.legal?.cap !== undefined && r.levelMax > r.legal.cap && <div><span className="tag fail">EXCEEDS LEGAL LIMIT</span></div>}</td>
            <td>{r.contributors.map((c) => `${c.material} ${pct(c.level)}`).join('; ')}</td></tr>))}
        </tbody></table>
      <p className="muted">{packs.allergens.records.length} Annex III entries carry the labelling clause in the loaded pack.</p>
    </>
  );
}
