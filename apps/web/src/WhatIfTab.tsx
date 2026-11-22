import { useEffect, useMemo, useState } from 'react';
import { compareFormulas, formulaToText, libraryWithArchive, parseFormula, withWeight, type WhatIfRow } from '@pc/engine';
import { analyse, type Analysis, type Packs, type Project } from './analysis';
import { compareAnalyses, checkRows, type CheckChange } from './compare';
import { inputHash } from './report';
import { statusTag } from './ResultsTab';
import { currentVersionRecord, hasUnsavedEdits, reportStates, saveVersion } from './versions';

const pct = (x: number, d = 4) => `${(x * 100).toFixed(d)} %`;
const gram = (x: number) => (Math.abs(x) >= 1 ? x.toFixed(3) : x.toPrecision(4));

interface Draft { row: WhatIfRow; weight: number; note: string }

function ChangeTable({ rows }: { rows: CheckChange[] }) {
  if (!rows.length) return <p>No check changes.</p>;
  return (
    <table>
      <thead><tr><th>Check</th><th>Substance</th><th>Before</th><th>After</th></tr></thead>
      <tbody>{rows.map((c) => (
        <tr key={`${c.kind}|${c.key}`}>
          <td>{c.kind}</td><td>{c.label}{c.worse && <> <span className="tag fail">WORSE</span></>}{c.direction && <span className="muted"> {c.direction === 'up' ? '(level a little higher)' : '(level lower)'}</span>}</td>
          <td>{c.before ? <>{statusTag(c.before.status)} {c.before.level !== undefined ? pct(c.before.level) : ''} <span className="muted">{c.before.detail}</span></> : <span className="muted">not present</span>}</td>
          <td>{c.after ? <>{statusTag(c.after.status)} {c.after.level !== undefined ? pct(c.after.level) : ''} <span className="muted">{c.after.detail}</span></> : <span className="muted">not present</span>}</td>
        </tr>))}
      </tbody>
    </table>
  );
}

function FormulaDiffView({ a, b }: { a: string; b: string }) {
  const d = compareFormulas(parseFormula(a).lines, parseFormula(b).lines);
  return (
    <>
      <p className="muted">{d.changed.length} changed, {d.added.length} added, {d.removed.length} removed, {d.unchanged} unchanged line(s).</p>
      {(d.changed.length + d.added.length + d.removed.length > 0) && (
        <table>
          <thead><tr><th>Line</th><th>Change</th><th className="num">Dilution before to after</th><th className="num">Weight g before to after</th></tr></thead>
          <tbody>
            {d.changed.map((c) => <tr key={`c${c.name}`}><td>{c.name}</td><td>changed</td><td className="num">{pct(c.before.dilution, 1)} to {pct(c.after.dilution, 1)}</td><td className="num">{c.before.weight} to {c.after.weight}</td></tr>)}
            {d.added.map((c) => <tr key={`a${c.name}`}><td>{c.name}</td><td>added</td><td className="num">{pct(c.dilution, 1)}</td><td className="num">{c.weight}</td></tr>)}
            {d.removed.map((c) => <tr key={`r${c.name}`}><td>{c.name}</td><td>removed</td><td className="num">{pct(c.dilution, 1)}</td><td className="num">{c.weight}</td></tr>)}
          </tbody>
        </table>
      )}
    </>
  );
}

export function WhatIfTab({ project, analysis: a, packs, update }: { project: Project; analysis: Analysis; packs: Packs; update: (p: Partial<Project>) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [cmpA, setCmpA] = useState('');
  const [cmpB, setCmpB] = useState('working');
  const [hash, setHash] = useState('');
  useEffect(() => { inputHash(project, packs).then(setHash); }, [project, packs]);

  const lines = a.lines;
  const preview = useMemo(() => {
    if (!draft) return null;
    const text = formulaToText(withWeight(lines, draft.row.lineIndex, draft.weight));
    const after = analyse({ ...project, materials: libraryWithArchive(project.materials, project.archive), formulaText: text }, packs);
    return { text, after, changes: compareAnalyses(a, after) };
  }, [draft, lines, project, packs, a]);

  const stressMode = project.mode === 'as-weighed' ? 'pure-only' : 'as-weighed';
  const stress = useMemo(() => analyse({ ...project, mode: stressMode }, packs), [project, packs, stressMode]);
  const normalRows = checkRows(a).filter((r) => r.kind === 'IFRA' || r.kind === 'EU Annex');
  const stressRows = new Map(checkRows(stress).map((r) => [`${r.kind}|${r.key}`, r]));

  const startDraft = (row: WhatIfRow) => {
    const w = row.maxWeight !== null ? Math.floor(row.maxWeight * 1e5) / 1e5 : row.weight;
    setDraft({ row, weight: w, note: '' });
    setNote(`${row.status === 'reduce' ? 'Reduced' : 'Changed'} ${row.lineName} from ${row.weight} g to ${w} g (what-if: ${row.target.source}).`);
  };
  const create = async () => {
    if (!draft || !preview) return;
    setBusy(true);
    try {
      const next = await saveVersion(project, packs, note, { formulaText: preview.text });
      update(next);
      setDraft(null);
    } finally { setBusy(false); }
  };
  const saveCurrent = async () => {
    setBusy(true);
    try { update(await saveVersion(project, packs, note || 'Saved without a note')); setNote(''); } finally { setBusy(false); }
  };

  const versionFormula = (key: string) => {
    if (key === 'working') return { label: 'working copy', text: project.formulaText, share: project.concentrateShare, mode: project.mode };
    const v = project.versions.find((x) => String(x.number) === key);
    return v ? { label: `version ${v.number}`, text: v.formulaText, share: v.concentrateShare, mode: v.mode } : null;
  };
  const A = cmpA ? versionFormula(cmpA) : null;
  const B = versionFormula(cmpB);
  const cmp = useMemo(() => {
    if (!A || !B) return null;
    const aa = analyse({ ...project, materials: libraryWithArchive(project.materials, project.archive), formulaText: A.text, concentrateShare: A.share, mode: A.mode }, packs);
    const bb = analyse({ ...project, materials: libraryWithArchive(project.materials, project.archive), formulaText: B.text, concentrateShare: B.share, mode: B.mode }, packs);
    return compareAnalyses(aa, bb);
  }, [A?.text, A?.share, A?.mode, B?.text, B?.share, B?.mode, project, packs]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = currentVersionRecord(project);
  const unsaved = hasUnsavedEdits(project);
  const states = hash ? reportStates(project, hash) : [];
  if (a.lines.length === 0) return <p>Paste a formula first.</p>;

  return (
    <>
      <h2>What-if reformulation</h2>
      <p className="muted">For every substance above 80 % of its limit (or over it), the largest weight of one material that keeps the substance within the <b>strictest</b> applicable limit, EU Annex cap or IFRA, with every other line unchanged. Nothing is applied automatically. Removing weight from one line also shrinks the concentrate, so every other level moves a little: the preview shows all checks before and after.</p>
      {a.whatIf.length === 0 ? <p>No substance is above 80 % of a limit.</p> : a.whatIf.map((r) => (
        <details key={`${r.lineIndex}-${r.target.id}`} open={r.status !== 'headroom'}>
          <summary>
            {r.status === 'reduce' && <span className="tag fail">REDUCE</span>}{r.status === 'headroom' && <span className="tag warn">NEAR LIMIT</span>}{r.status === 'infeasible' && <span className="tag fail">CANNOT FIX HERE</span>}{' '}
            <b>{r.lineName}</b>: now {r.weight} g{r.maxWeight !== null && <>, maximum <b>{gram(r.maxWeight)} g</b> ({r.changePct! > 0 ? `reduce by ${r.changePct!.toFixed(1)} %` : `room to add ${(-r.changePct!).toFixed(1)} %`})</>}
            <span className="muted"> · {r.target.label} is {pct(r.levelBefore)} = {(r.utilisation * 100).toFixed(1)} % of {pct(r.target.limit)} ({r.target.source})</span>
          </summary>
          <ol>{r.arithmetic.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {r.otherTargets.length > 0 && <p className="muted">Other limits on this line: {r.otherTargets.map((o) => `${o.label}: ${o.maxWeight === null ? 'no bound' : `${gram(o.maxWeight)} g`}`).join('; ')}.</p>}
          <button className="btn" onClick={() => startDraft(r)} disabled={r.status === 'infeasible'}>Preview a new version with this change</button>
        </details>
      ))}

      {draft && preview && (
        <section style={{ border: '2px solid var(--accent)', padding: 12, margin: '14px 0' }} aria-label="New version preview">
          <h3 style={{ marginTop: 0 }}>Preview: {draft.row.lineName} to a new weight</h3>
          <div className="row">
            <label className="f">New weight (g)
              <input type="number" step="any" min="0" value={draft.weight} onChange={(e) => setDraft({ ...draft, weight: Number(e.target.value) })} />
            </label>
            <span className="muted">Maximum allowed {draft.row.maxWeight !== null ? `${gram(draft.row.maxWeight)} g` : 'not bounded'}; current {draft.row.weight} g. Rounded down to 5 decimals; weigh to your balance and edit.</span>
          </div>
          {draft.row.maxWeight !== null && draft.weight > draft.row.maxWeight && <div className="banner warn">This weight is above the maximum: the limit will still be exceeded.</div>}
          <h4>Formula lines that change</h4>
          <FormulaDiffView a={formulaToText(lines)} b={preview.text} />
          <h4>All checks, before and after</h4>
          <ChangeTable rows={preview.changes} />
          <label className="f">Note for the new version
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <p className="muted">Creating the version keeps the old one, archives its review, starts the new version without a frozen snapshot, clears the ticks whose text changed, and stores the formula in normalised form (name, dilution as a fraction, weight).</p>
          <div className="row">
            <button className="btn" onClick={create} disabled={busy || !note.trim()}>Create version {(project.versions.length ? Math.max(...project.versions.map((v) => v.number)) : 1) + 1} with this change</button>
            <button className="btn sec" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </section>
      )}

      <h2>Stress check: the other reading of the share</h2>
      <div className="banner warn"><b>STRESS CHECK, not the result for this product.</b> The main results read the share as the {project.mode === 'as-weighed' ? 'whole concentrate as weighed' : 'pure material only'}. This table re-runs every limit under the alternative reading ({stressMode === 'pure-only' ? 'only the pure material counts toward the share, so levels are higher when materials are diluted' : 'the whole concentrate as weighed counts toward the share'}). Total {stressMode === 'pure-only' ? 'pure material' : 'concentrate'}: {gram(stressMode === 'pure-only' ? stress.totals.pureTotal : stress.totals.concentrateTotal)} g.</div>
      <table>
        <thead><tr><th>Check</th><th>Substance</th><th className="num">Level (main reading)</th><th>Main status</th><th className="num">Level (stress)</th><th>Stress status</th></tr></thead>
        <tbody>{normalRows.map((r) => {
          const s = stressRows.get(`${r.kind}|${r.key}`);
          const newFail = s && (s.status === 'fail' || s.status === 'present-prohibited') && r.status !== 'fail' && r.status !== 'present-prohibited';
          return (
            <tr key={`${r.kind}|${r.key}`}>
              <td>{r.kind}</td><td>{r.label}</td><td className="num">{r.level !== undefined ? pct(r.level) : '–'}</td><td>{statusTag(r.status)}</td>
              <td className="num">{s?.level !== undefined ? pct(s.level) : '–'}</td><td>{s ? statusTag(s.status) : '–'}{newFail && <> <span className="tag fail">FAILS UNDER STRESS</span></>}</td>
            </tr>
          );
        })}</tbody>
      </table>

      <h2>Formula versions</h2>
      <p className="muted">Each version has a number, date, note and hash. Reports and the assessor review belong to one version. A new version never overwrites an older one.</p>
      {unsaved && <div className="banner warn"><b>{cur ? `The working copy differs from version ${cur.number}.` : 'This formula has not been saved as a version yet.'}</b> Save it so reports can be tied to it.</div>}
      <div className="row">
        <label className="f" style={{ flex: 1, minWidth: 260 }}>Author note for the new version<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn" onClick={saveCurrent} disabled={busy || (!unsaved && project.versions.length > 0)}>{project.versions.length ? 'Save working copy as a new version' : 'Save as version 1'}</button>
      </div>
      {project.versions.length > 0 && (
        <table>
          <thead><tr><th>Version</th><th>Date</th><th>Note</th><th>Hash</th><th className="num">Lines</th><th>Reports issued</th><th><span className="sr">Action</span></th></tr></thead>
          <tbody>{[...project.versions].reverse().map((v) => (
            <tr key={v.number}>
              <td>{v.number} {v.number === project.currentVersion && <span className="tag ok">CURRENT</span>}</td><td>{v.date}</td><td>{v.note}{v.parent ? <span className="muted"> (from version {v.parent})</span> : null}</td>
              <td><code>{v.hash.slice(0, 12)}</code></td><td className="num">{parseFormula(v.formulaText).lines.length}</td><td>{v.issued.length}</td>
              <td>{v.number !== project.currentVersion && <button className="btn sec" disabled={busy} onClick={async () => { setBusy(true); try { update(await saveVersion(project, packs, `Restored from version ${v.number}`, { formulaText: v.formulaText, concentrateShare: v.concentrateShare, mode: v.mode })); } finally { setBusy(false); } }}>Restore as a new version</button>}</td>
            </tr>))}
          </tbody>
        </table>
      )}

      {project.versions.length > 0 && (
        <>
          <h3>Compare two versions</h3>
          <div className="row">
            <label className="f">From
              <select value={cmpA} onChange={(e) => setCmpA(e.target.value)}>
                <option value="">choose…</option>
                {project.versions.map((v) => <option key={v.number} value={v.number}>version {v.number}</option>)}
                <option value="working">working copy</option>
              </select>
            </label>
            <label className="f">To
              <select value={cmpB} onChange={(e) => setCmpB(e.target.value)}>
                {project.versions.map((v) => <option key={v.number} value={v.number}>version {v.number}</option>)}
                <option value="working">working copy</option>
              </select>
            </label>
          </div>
          {A && B && cmp && (
            <>
              <h4>Formula lines: {A.label} to {B.label}</h4>
              <FormulaDiffView a={A.text} b={B.text} />
              <h4>Check results</h4>
              <ChangeTable rows={cmp} />
            </>
          )}
        </>
      )}

      {states.length > 0 && (
        <>
          <h3>Reports issued</h3>
          <table>
            <thead><tr><th>Report</th><th>Version</th><th>Issued</th><th>State</th></tr></thead>
            <tbody>{states.map((r, i) => (
              <tr key={i}><td>{r.title}</td><td>{r.version}</td><td>{r.date}</td><td>{r.outdated ? <><span className="tag fail">OUTDATED, REASSESS</span> <span className="muted">{r.reason}</span></> : <span className="tag ok">CURRENT</span>}</td></tr>))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
