import { useEffect, useState } from 'react';
import type { MaterialRecord } from '@pc/engine';
import type { Analysis, Packs, Project } from './analysis';
import { decisionPoints, fingerprint, isOutdated, reviewSummary, stateOf, type DecisionPoint } from './review';
import { inputHash } from './report';
import { reportStates } from './versions';
import { stageOfDecision } from './stageData';

export function OutdatedBanner({ project, packs }: { project: Project; packs: Packs }) {
  const [hash, setHash] = useState('');
  useEffect(() => { inputHash(project, packs).then(setHash); }, [project, packs]);
  if (!hash) return null;
  const outdatedReview = isOutdated(project, hash);
  const outdatedReports = reportStates(project, hash).filter((r) => r.outdated);
  if (!outdatedReview && !outdatedReports.length) return null;
  return (
    <div className="banner fail" role="alert">
      <b>Outdated, reassess.</b>
      {outdatedReview && <div>The formula, library, exposure, tox entries or a data pack changed since the review was frozen on {project.snapshot!.date}. Documents generated now carry a different input hash.</div>}
      {outdatedReports.length > 0 && <div>{outdatedReports.length} issued report(s) no longer match the current formula: {[...new Set(outdatedReports.map((r) => `${r.title} (version ${r.version})`))].slice(0, 6).join('; ')}.</div>}
    </div>
  );
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function ExceptionRow({ m, assessor, set }: { m: MaterialRecord; assessor: string; set: (next: MaterialRecord) => void }) {
  const [reason, setReason] = useState('');
  return (
    <div>
      <label className="f">Documented exception (why this material can go to review without a verified identity)
        <textarea style={{ minHeight: 48 }} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <button className="btn sec" disabled={!reason.trim() || !assessor.trim()} title={assessor.trim() ? '' : 'Enter the assessor name first'} onClick={() => set({ ...m, readyException: { reason: reason.trim(), date: todayIso(), by: assessor.trim() } })}>Accept as exception</button>
    </div>
  );
}

export function ReviewTab({ project, update, analysis, packs, goToStage }: { project: Project; update: (p: Partial<Project>) => void; analysis: Analysis; packs: Packs; goToStage: (stageId: string) => void }) {
  const [hash, setHash] = useState('');
  useEffect(() => { inputHash(project, packs).then(setHash); }, [project, packs]);
  const dps = decisionPoints(analysis, project, packs);
  const sum = reviewSummary(dps, project.review);
  const setEntry = (d: DecisionPoint, patch: { reviewed?: boolean; note?: string }) => {
    const prev = project.review[d.id] ?? { reviewed: false, note: '' };
    const next = { ...prev, ...patch };
    if (patch.reviewed === true) { next.fingerprint = fingerprint(d.detail); next.reviewedOn = new Date().toISOString().slice(0, 10); }
    if (patch.reviewed === false) { next.fingerprint = undefined; next.reviewedOn = undefined; }
    update({ review: { ...project.review, [d.id]: next } });
  };
  const cats = [...new Set(dps.map((d) => d.category))];
  const rd = analysis.readiness;
  const marked = !!project.readyOn && rd.ready;
  const setMat = (next: MaterialRecord) => update({ materials: project.materials.map((x) => (x.id === next.id ? next : x)) });
  if (analysis.lines.length === 0) return <p>Paste a formula first.</p>;
  return (
    <>
      <h2>Assessor review</h2>
      <p className="muted">One line per decision point. Ticking "reviewed" is the assessor's own act: the software never ticks anything and never concludes. If the text a tick refers to changes later, the tick turns into "changed since review" and must be given again.</p>
      <OutdatedBanner project={project} packs={packs} />
      <h3>Ready for assessor review</h3>
      {project.readyOn && !rd.ready && <div className="banner fail" role="alert">This formula was marked ready on {project.readyOn}, but {rd.blockers.length} material(s) no longer have a verified identity. It is not ready.</div>}
      {rd.ready ? (
        <div className="row">
          {marked ? <span className="tag ok">MARKED READY {project.readyOn}</span> : <button className="btn" onClick={() => update({ readyOn: todayIso() })}>Mark ready for assessor review</button>}
          {marked && <button className="btn sec" onClick={() => update({ readyOn: undefined })}>Withdraw</button>}
          {rd.excepted.length > 0 && <span className="muted">{rd.excepted.length} material(s) pass by documented exception, listed below and in the review record.</span>}
        </div>
      ) : (
        <div className="banner fail" role="alert">
          <b>Not ready: {rd.blockers.length} material(s) without a verified identity.</b> Record each from a supplier document (Supplier documents tab, section 3 of the SDS), or the assessor accepts a documented exception.
          <table>
            <thead><tr><th>Material</th><th>Why blocked / exception</th></tr></thead>
            <tbody>
              {rd.blockers.map((bl) => {
                const m = project.materials.find((x) => x.id === bl.id)!;
                return (
                  <tr key={bl.id}><td>{bl.name}<div className="muted">{bl.reason}</div></td><td><ExceptionRow m={m} assessor={project.assessorName} set={setMat} /></td></tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {rd.excepted.length > 0 && (
        <table>
          <thead><tr><th>Material</th><th>Exception</th><th>Date</th><th><span className="sr">Action</span></th></tr></thead>
          <tbody>{rd.excepted.map((x) => { const m = project.materials.find((y) => y.id === x.id)!; return <tr key={x.id}><td>{x.name}</td><td>{x.reason}{m.readyException?.by ? ` (${m.readyException.by})` : ''}</td><td>{x.date}</td><td><button className="btn sec" onClick={() => setMat({ ...m, readyException: undefined })}>Remove exception</button></td></tr>; })}</tbody>
        </table>
      )}
      <div className="cards">
        <div className="card">Decision points<b>{sum.total}</b></div>
        <div className="card">Reviewed<b>{sum.reviewed}</b></div>
        <div className="card">Open<b>{sum.open}</b></div>
        <div className="card">Changed since review<b>{sum.changed}</b></div>
      </div>
      <div className="row">
        <label className="f">Assessor name (not pre-filled)<input value={project.assessorName} onChange={(e) => update({ assessorName: e.target.value })} /></label>
        <button className="btn" disabled={!marked || !hash || !project.assessorName.trim()} title={marked ? '' : 'Not ready for assessor review'} onClick={() => update({ snapshot: { hash, date: new Date().toISOString().slice(0, 10), assessor: project.assessorName.trim() } })}>
          Freeze review snapshot
        </button>
        {project.snapshot && <span className="muted">Frozen {project.snapshot.date} by {project.snapshot.assessor}, input hash {project.snapshot.hash.slice(0, 16)}</span>}
      </div>
      {cats.map((c) => (
        <section key={c}>
          <h3 style={{ margin: '18px 0 4px' }}>{c}</h3>
          <table>
            <thead><tr><th style={{ width: 90 }}>Reviewed</th><th>Decision point and what the software assumed</th><th style={{ width: '30%' }}>Note</th></tr></thead>
            <tbody>
              {dps.filter((d) => d.category === c).map((d) => {
                const e = project.review[d.id];
                const st = stateOf(d, e);
                return (
                  <tr key={d.id}>
                    <td>
                      <input type="checkbox" aria-label={`Reviewed: ${d.title}`} disabled={!marked} checked={st === 'reviewed'} onChange={(ev) => setEntry(d, { reviewed: ev.target.checked })} />{' '}
                      {st === 'reviewed' ? <span className="tag ok">REVIEWED</span> : st === 'changed' ? <span className="tag fail">CHANGED</span> : <span className="tag warn">OPEN</span>}
                      {e?.reviewedOn && st === 'reviewed' && <div className="muted">{e.reviewedOn}</div>}
                    </td>
                    <td><b>{d.title}</b><div>{d.detail}</div><div><button className="btn sec" onClick={() => goToStage(stageOfDecision(d.id))} aria-label={`Open stage ${stageOfDecision(d.id)} for: ${d.title}`}>Stage {stageOfDecision(d.id)}: where to find the rule</button></div></td>
                    <td><textarea style={{ minHeight: 48 }} aria-label={`Note: ${d.title}`} value={e?.note ?? ''} onChange={(ev) => setEntry(d, { note: ev.target.value })} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
      <p className="muted">Download the review record from the Documents tab.</p>
    </>
  );
}
