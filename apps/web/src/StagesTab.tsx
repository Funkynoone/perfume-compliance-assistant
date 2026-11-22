import { useState } from 'react';
import type { Analysis, Packs, Project } from './analysis';
import { LINKS_CHECKED, STAGES, STATUS_LABEL, STATUS_TONE, resolveRef, stageSummary, summaryLine } from './stages';
import type { StageTab } from './stageData';

const WHO = { owner: 'Owner', assessor: 'Assessor', both: 'Owner and assessor' } as const;
const TAB_LABEL: Record<StageTab, string> = {
  formula: '1 Formula', library: '2 Material library', suppliers: '2b Supplier documents', results: '3 Results', tox: '4 Tox and MoS', product: '4b Finished product', docs: '5 Documents', review: '6 Assessor review',
  packs: '7 Data packs', whatif: '8 What-if and versions', substances: '9 Substance browser', limits: '10 Known limitations',
};

/** The stages of the CPSR and the PIF, in order, with where each rule comes from. */
export function StagesTab({ project, analysis, packs, goTo, focus }: { project: Project; analysis: Analysis | null; packs: Packs | null; goTo: (tab: StageTab) => void; focus: string | null }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(focus ? [focus] : []));
  if (!analysis) return <p>Data packs not loaded.</p>;
  const { summary, states } = stageSummary(project, analysis, packs ?? undefined);
  const toggle = (id: string, on: boolean) => setOpen((o) => { const n = new Set(o); if (on) n.add(id); else n.delete(id); return n; });
  return (
    <>
      <h2>Stages of the safety report</h2>
      <p className="muted">The stages that have to be done for the cosmetic product safety report (CPSR) and the product information file (PIF), in order: what to do, who does it, what evidence is needed, how far the app has a record of it, and where the rule comes from. A status only says whether a record exists in the app. It never says that a stage is complete or safe, and it never concludes.</p>
      <div className="banner warn" role="status"><b>{summaryLine(summary)}</b></div>
      <p className="muted">Links open the source in your browser and need an internet connection; the app itself makes no network request. Each reference shows the section and, for the SCCS Notes of Guidance, the printed page (PDF page = printed page + 4). Links were opened and checked on {LINKS_CHECKED}.</p>
      {STAGES.map((s) => {
        const state = states[s.id];
        return (
          <details key={s.id} open={open.has(s.id)} onToggle={(e) => toggle(s.id, (e.currentTarget as HTMLDetailsElement).open)} id={`stage-${s.id}`}>
            <summary>
              <span className={`tag ${STATUS_TONE[state.status]}`}>{STATUS_LABEL[state.status]}</span> <b>{s.number}</b> {s.title} <span className="muted">· {WHO[s.who]}</span>
            </summary>
            <p>{state.detail}</p>
            <h3 style={{ fontSize: 14, margin: '10px 0 4px' }}>What to do</h3>
            <ol>{s.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
            <h3 style={{ fontSize: 14, margin: '10px 0 4px' }}>Evidence needed</h3>
            <ul>{s.evidence.map((x, i) => <li key={i}>{x}</li>)}</ul>
            <h3 style={{ fontSize: 14, margin: '10px 0 4px' }}>In the app</h3>
            <p>{s.appNote}</p>
            <div className="row">
              <button className="btn" onClick={() => goTo(s.appTab)}>Open in the app: {TAB_LABEL[s.appTab]}</button>
              {s.alsoTabs?.map((t) => <button key={t} className="btn sec" onClick={() => goTo(t)}>{TAB_LABEL[t]}</button>)}
            </div>
            <h3 style={{ fontSize: 14, margin: '10px 0 4px' }}>Where to find the rule</h3>
            <ul>
              {s.refs.map((r, i) => {
                const x = resolveRef(r);
                return (
                  <li key={i}>
                    {x.url ? <a href={x.url} target="_blank" rel="noopener noreferrer">{x.text}</a> : <span>{x.text}</span>}
                    {x.url ? <div className="muted"><code>{x.url}</code></div> : <div className="muted">{x.noLink}</div>}
                    <div className="muted">{x.why}</div>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </>
  );
}
