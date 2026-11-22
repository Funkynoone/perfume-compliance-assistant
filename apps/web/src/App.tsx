import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_COVERAGE_THRESHOLD, DOC_LABEL, DOC_STATUS_LABEL, compositionStatus, libraryCompleteness, linesUsing, materialStatus, requiredDocs, setDocStatus, sharingIdentity,
  type Dictionary, type DocStatus, type NcsRecord, type MaterialRecord, type MaterialType,
} from '@pc/engine';
import { CasTag, IdentityPanel, IdentityTag } from './IdentityUI';
import { SuppliersTab } from './SuppliersTab';
import { SubstancesTab } from './SubstancesTab';
import { StagesTab } from './StagesTab';
import { AddToFormula } from './AddToFormula';
import { appendFormulaLine } from './formulaEdit';
import { LimitationsTab } from './LimitationsTab';
import { NcsPanel } from './NcsPanel';
import { CompositionPanel } from './CompositionPanel';
import { applyCasColumn, confirmAll, makeDictionary, rematchUnresolved, syncProject } from './autoMatch';
import { analyse, emptyProject, type Analysis, type Packs, type Project } from './analysis';
import { ToxTab } from './ToxTab';
import { ProductTab } from './ProductTab';
import { DocsTab } from './DocsTab';
import { PacksTab } from './PacksTab';
import { ResultsTab } from './ResultsTab';
import { exampleFormula } from './packsEmbedded';
import { WhatIfTab } from './WhatIfTab';
import { OutdatedBanner, ReviewTab } from './ReviewTab';
import { SafetyBar } from './SafetyBar';
import { loadPacks, loadProject, mirrorProject, saveProject } from './store';
import { packSummary } from './safety';
import { BUILD_DATE } from './packsEmbedded';

const pct = (x: number, d = 4) => `${(x * 100).toFixed(d)} %`;
type Tab = 'stages' | 'formula' | 'library' | 'suppliers' | 'substances' | 'limits' | 'results' | 'tox' | 'product' | 'docs' | 'review' | 'packs' | 'whatif';

const TABS: { id: Tab; label: string }[] = [
  { id: 'stages', label: '0 Stages' }, { id: 'formula', label: '1 Formula' }, { id: 'library', label: '2 Material library' }, { id: 'suppliers', label: '2b Supplier documents' },
  { id: 'results', label: '3 Results' }, { id: 'tox', label: '4 Tox and MoS' }, { id: 'product', label: '4b Finished product' }, { id: 'docs', label: '5 Documents' }, { id: 'review', label: '6 Assessor review' },
  { id: 'packs', label: '7 Data packs' }, { id: 'whatif', label: '8 What-if and versions' }, { id: 'substances', label: '9 Substance browser' }, { id: 'limits', label: '10 Known limitations' },
];

export function App() {
  const [project, setProject] = useState<Project | null>(null);
  const [packs, setPacks] = useState<Packs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('formula'); // the app still opens on the formula
  const [stageFocus, setStageFocus] = useState<string | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    loadProject().then((p) => { setProject(p); loaded.current = true; });
    loadPacks().then(setPacks).catch((e) => setError(String(e.message ?? e)));
  }, []);
  useEffect(() => {
    if (!loaded.current || !project) return;
    mirrorProject(project);
    const t = setTimeout(() => saveProject(project), 250);
    const flush = () => { void saveProject(project); };
    window.addEventListener('pagehide', flush);
    return () => { clearTimeout(t); window.removeEventListener('pagehide', flush); };
  }, [project]);

  const analysis = useMemo(() => (project && packs ? analyse(project, packs) : null), [project, packs]);
  const dict = useMemo(() => (packs ? makeDictionary(packs) : null), [packs]);
  // projects saved before the archive existed carry every material they ever had: move the unused ones to the archive once
  const migrated = useRef(false);
  useEffect(() => {
    if (project && dict && !migrated.current) { migrated.current = true; setProject(syncProject(project, dict, false)); }
  }, [project, dict]);
  if (!project) return <main>Loading…</main>;
  const onTabKey = (e: React.KeyboardEvent) => {
    const order = TABS.map((x) => x.id);
    const i = order.indexOf(tab);
    const next = e.key === 'ArrowRight' ? order[(i + 1) % order.length] : e.key === 'ArrowLeft' ? order[(i + order.length - 1) % order.length] : e.key === 'Home' ? order[0] : e.key === 'End' ? order[order.length - 1] : null;
    if (next) { e.preventDefault(); setTab(next); document.getElementById(`tab-${next}`)?.focus(); }
  };
  // the library follows the formula: whenever the formula text changes, unused entries go to the archive and matching archived ones come back
  const update = (patch: Partial<Project>) => setProject('formulaText' in patch ? syncProject({ ...project, ...patch }, dict, true) : { ...project, ...patch });
  const setFormula = (text: string, create: boolean) => setProject(syncProject({ ...project, formulaText: text }, dict, create));
  const addLine = (name: string, dilutionPercent: number, weightG: number) => update({ formulaText: appendFormulaLine(project.formulaText, name, dilutionPercent, weightG) });

  return (
    <>
      <a className="skip" href="#panel" onClick={(e) => { e.preventDefault(); document.getElementById('panel')?.focus(); }}>Skip to the content</a>
      <header className="top">
        <h1>Perfume Compliance Assistant</h1>
        <span className="draft">DRAFT: not valid until reviewed and signed by a qualified safety assessor</span>
        <SafetyBar project={project} packs={packs} setProject={(p) => setProject(syncProject(p, dict, false))} loaded />
      </header>
      <nav aria-label="Sections">
      <div role="tablist" aria-label="Sections" className="tabs">
        {TABS.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls="panel" tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)} onKeyDown={onTabKey}>{t.label}</button>
        ))}
      </div>
      </nav>
      <main>
        <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={-1}>
        {error && <div className="banner fail" role="alert">{error}</div>}
        {tab === 'stages' && <StagesTab key={stageFocus ?? 'none'} project={project} analysis={analysis} packs={packs} goTo={setTab} focus={stageFocus} />}
        {tab === 'formula' && <FormulaTab project={project} update={update} setFormula={setFormula} replaceProject={setProject} analysis={analysis} dict={dict} goStages={() => setTab('stages')} />}
        {tab === 'library' && <LibraryTab project={project} update={update} analysis={analysis} dict={dict} ncs={packs?.ncs?.ncs ?? []} addLine={addLine} />}
        {tab === 'substances' && <SubstancesTab packs={packs} addLine={addLine} />}
        {tab === 'limits' && <LimitationsTab />}
        {tab === 'suppliers' && <SuppliersTab project={project} update={update} analysis={analysis} />}
        {packs && tab !== 'review' && <OutdatedBanner project={project} packs={packs} />}
        {tab === 'review' && (analysis && packs ? <ReviewTab project={project} update={update} analysis={analysis} packs={packs} goToStage={(id) => { setStageFocus(id); setTab('stages'); }} /> : <p>Data packs not loaded.</p>)}
        {tab === 'whatif' && (analysis && packs ? <WhatIfTab project={project} analysis={analysis} packs={packs} update={update} /> : <p>Data packs not loaded.</p>)}
        {tab === 'packs' && (packs ? <PacksTab packs={packs} analysis={analysis} /> : <p>Data packs not loaded.</p>)}
        {tab === 'docs' && (analysis && packs ? <DocsTab project={project} analysis={analysis} packs={packs} update={update} /> : <p>Data packs not loaded.</p>)}
        {tab === 'product' && (analysis ? <ProductTab project={project} update={update} analysis={analysis} /> : <p>Data packs not loaded.</p>)}
        {tab === 'tox' && <ToxTab project={project} update={update} analysis={analysis} />}
        {tab === 'results' && (analysis && packs ? <ResultsTab analysis={analysis} packs={packs} project={project} update={update} /> : <p>Data packs not loaded.</p>)}
        </div>
      </main>
      <footer>
        {packs ? `Data packs: ${packSummary(packs, { buildDate: BUILD_DATE })}` : 'Data packs: not loaded'}
        {' · '}Stored on this device only. Nothing is sent anywhere.
      </footer>
    </>
  );
}

function FormulaTab({ project, update, setFormula, replaceProject, analysis, dict, goStages }: { project: Project; update: (p: Partial<Project>) => void; setFormula: (text: string, create: boolean) => void; replaceProject: (p: Project) => void; analysis: Analysis | null; dict: Dictionary | null; goStages: () => void }) {
  const [confirm, setConfirm] = useState<null | 'new' | 'empty'>(null);
  const [casText, setCasText] = useState('');
  const [casMsg, setCasMsg] = useState<string[]>([]);
  const matFor = (name: string) => project.materials.find((m) => [m.name, ...m.aliases].includes(name));

  const onFormulaChange = (text: string) => {
    // a big jump in length is a paste: identify every material straight away. Typing only moves entries to and from the archive.
    const pasted = !!dict && Math.abs(text.length - project.formulaText.length) > 15;
    setFormula(text, pasted);
  };
  const rerun = () => {
    if (!dict) return;
    const s = syncProject(project, dict, true);
    update({ materials: rematchUnresolved(s, dict), archive: s.archive });
  };
  const loadExample = () => { if (dict) update({ name: 'Example formula', formulaText: exampleFormula }); };
  const startNew = () => {
    // the formula, its versions and its review belong together and are cleared; the archive, substance data and exposure settings stay
    replaceProject(syncProject({ ...project, name: 'Untitled fragrance', formulaText: '', versions: [], currentVersion: 0, review: {}, snapshot: undefined, readyOn: undefined, annexJustifications: {} }, dict, false));
    setConfirm(null);
  };
  const startEmpty = () => { replaceProject(emptyProject()); setConfirm(null); };
  const applyCas = () => {
    const r = applyCasColumn(project, casText);
    update({ materials: r.materials });
    setCasMsg([`${r.applied} CAS number(s) applied.`, ...r.errors]);
  };
  const unconfirmed = analysis?.unconfirmedMaterials.length ?? 0;
  return (
    <>
      <h2>Formula</h2>
      <p><button className="btn sec" onClick={goStages}>Start here: Stages</button> <span className="muted">Every stage of the safety report in order, with who does it, the evidence and the rule behind it.</span></p>
      <p className="muted">Paste a table with columns Material, Dilution, Weight (g). Tab, comma or semicolon separated. Units, % signs and decimal commas are accepted. TOTAL rows and header rows are ignored. Relative and Absolute columns are ignored and recomputed. Every material is matched to a CAS number automatically from names (IFRA and EU lists plus a trade-name table); you can correct anything afterwards.</p>
      <label className="f">Fragrance name
        <input value={project.name} onChange={(e) => update({ name: e.target.value })} />
      </label>
      <textarea aria-label="Formula table" value={project.formulaText} onChange={(e) => onFormulaChange(e.target.value)} onBlur={rerun} placeholder={'Iso E Super (IFF)\t100%\t1.100g\nElemi resinoid\t10%\t0.800g'} />
      <div className="row">
        <label className="f">Concentrate share of finished product (%)
          <input type="number" min="0.1" max="100" step="0.1" value={+(project.concentrateShare * 100).toFixed(4)} onChange={(e) => update({ concentrateShare: Number(e.target.value) / 100 })} />
        </label>
        <label className="f">Share definition
          <select value={project.mode} onChange={(e) => update({ mode: e.target.value as Project['mode'] })}>
            <option value="as-weighed">Whole concentrate as weighed (default)</option>
            <option value="pure-only">Pure material only (sensitivity, levels about 20 % higher)</option>
          </select>
        </label>
        <button className="btn sec" onClick={rerun} disabled={!dict}>Re-run auto-match</button>
        <button className="btn sec" onClick={loadExample} disabled={!dict}>Load example formula</button>
        <button className="btn sec" onClick={() => setConfirm('new')}>Start new formula</button>
        <button className="btn sec" onClick={() => setConfirm('empty')}>Start a completely empty project</button>
      </div>
      {confirm === 'new' && (
        <div className="banner warn" role="alertdialog" aria-label="Start a new formula">
          <b>Start a new formula?</b> The formula text, its saved versions, its assessor review and its justifications are cleared. The {project.materials.length} materials of this formula move to the archive, which then holds {project.archive.length + project.materials.length} entries; points of departure and exposure settings are kept. Export the project first if you want to keep the old formula.{' '}
          <button className="btn" onClick={startNew}>Yes, start a new formula</button> <button className="btn sec" onClick={() => setConfirm(null)}>Cancel</button>
        </div>
      )}
      {confirm === 'empty' && (
        <div className="banner fail" role="alertdialog" aria-label="Start a completely empty project">
          <b>Start a completely empty project?</b> Everything is deleted: the formula, the library, the archive ({project.archive.length} entries), points of departure, exposure settings and reviews. Export the project first if you may need it.{' '}
          <button className="btn" onClick={startEmpty}>Yes, delete everything</button> <button className="btn sec" onClick={() => setConfirm(null)}>Cancel</button>
        </div>
      )}
      {analysis && (
        <>
          <div className="cards">
            <div className="card">Lines<b>{analysis.lines.length}</b></div>
            <div className="card">Concentrate as weighed<b>{analysis.totals.concentrateTotal.toFixed(3)} g</b></div>
            <div className="card">Pure total<b>{analysis.totals.pureTotal.toFixed(3)} g</b></div>
            <div className="card">Identity not confirmed<b>{unconfirmed}</b></div>
            <div className="card">Not checked<b>{analysis.notChecked.length}</b></div>
          </div>
          {unconfirmed > 0 && (
            <div className="banner warn">
              <b>{unconfirmed} material(s) were matched automatically and are not confirmed.</b> Results that rest on them are labelled provisional.{' '}
              <button className="btn" onClick={() => update({ materials: confirmAll(project) })}>Confirm all auto-matches</button>
            </div>
          )}
          {analysis.rejected.length > 0 && (
            <div className="banner warn"><b>{analysis.rejected.length} row(s) not read</b> (header, or no valid dilution and weight): <code>{analysis.rejected.join(' ⏎ ')}</code></div>
          )}
          {analysis.notChecked.length > 0 && (
            <div className="banner warn"><b>Not checked ({analysis.notChecked.length}):</b> {analysis.notChecked.join(', ')}. No dictionary entry, or a candidate still to choose. Open the material library to choose a candidate or type the CAS number.</div>
          )}
          {analysis.constituentsUnknown.length > 0 && (
            <div className="banner warn"><b>Constituents unknown ({analysis.constituentsUnknown.length}):</b> {analysis.constituentsUnknown.join(', ')}. Identity matched; no composition invented. Enter the supplier table in the library. Allergen results stay incomplete until then.</div>
          )}
          <details>
            <summary>Paste a column of CAS numbers (one per formula line, in order)</summary>
            <textarea style={{ minHeight: 90 }} aria-label="CAS column" value={casText} onChange={(e) => setCasText(e.target.value)} placeholder={'78-70-6\n\n97-54-1'} />
            <button className="btn" onClick={applyCas}>Apply CAS column</button>
            {casMsg.map((m, i) => <div key={i} className={i === 0 ? 'muted' : 'banner warn'}>{m}</div>)}
          </details>
          <table>
            <thead><tr><th>Material</th><th className="num">Dilution</th><th className="num">Weight g</th><th className="num">Pure g</th><th className="num">Level in product</th><th>CAS</th><th>Identity</th></tr></thead>
            <tbody>
              {analysis.totals.perLine.map((pl, i) => {
                const l = analysis.lines[i];
                const m = matFor(l.name);
                return (
                  <tr key={i}>
                    <td>{l.name}{l.warnings.map((w) => <div key={w} className="muted">⚠ {w}</div>)}</td>
                    <td className="num">{pct(l.dilution, 1)}</td><td className="num">{l.weight.toFixed(3)}</td><td className="num">{pl.pureG.toFixed(4)}</td>
                    <td className="num">{pct(pl.levelInProduct)}</td>
                    <td><CasTag m={m} /></td>
                    <td><IdentityTag m={m} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}

function LibraryTab({ project, update, analysis, dict, ncs, addLine }: { project: Project; update: (p: Partial<Project>) => void; analysis: Analysis | null; dict: Dictionary | null; ncs: NcsRecord[]; addLine: (name: string, dilutionPercent: number, weightG: number) => void }) {
  const set = (id: string, patch: Partial<MaterialRecord>) => update({ materials: project.materials.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  // the library shows only the materials of the current formula, one entry per identity
  const mats = analysis ? analysis.formulaMaterials : project.materials;
  const comp = libraryCompleteness(mats);
  const [confirmAll_, setConfirmAll] = useState(false);
  return (
    <>
      <h2>Material library</h2>
      <div className="cards">
        <div className="card">Materials<b>{comp.materials}</b></div>
        <div className="card">With valid CAS or constituents<b>{comp.withCas}</b></div>
        <div className="card">All documents received<b>{comp.withAllDocs}</b></div>
        <div className="card">Open gaps<b>{comp.totalGaps}</b></div>
        <div className="card">Identity not confirmed<b>{analysis?.unconfirmedMaterials.length ?? 0}</b></div>
      </div>
      {(analysis?.unconfirmedMaterials.length ?? 0) > 0 && <p><button className="btn" onClick={() => update({ materials: confirmAll(project) })}>Confirm all auto-matches</button></p>}
      <div className="row">
        <label className="f">Composition coverage threshold (%): listed constituents must account for at least this share of a natural, mixture or base before its composition can be accepted
          <input type="number" min="1" max="100" step="1" value={Math.round((project.coverageThreshold ?? DEFAULT_COVERAGE_THRESHOLD) * 100)} onChange={(e) => { const v = Number(e.target.value); if (v >= 1 && v <= 100) update({ coverageThreshold: v / 100 }); }} />
        </label>
      </div>
      <p className="muted">A material without a valid CAS number cannot be checked against IFRA or allergen lists. Natural and mixture materials need a constituent table from the supplier; until then they count as "constituents unknown".</p>
      <p className="muted">Request emails, the tracker and the safety data sheet form are in the tab 2b Supplier documents.</p>
      {mats.length === 0 && <p>No materials yet. Paste a formula on the Formula tab: entries are created and matched automatically. Materials of an earlier formula are in the archive below.</p>}
      <p className="muted">This library shows the {mats.length} material(s) of the current formula ({analysis?.lines.length ?? 0} lines). A line has its own entry unless its name or alias is the same; lines that share a CAS number are shown with a note. Anything the formula no longer uses is in the archive at the bottom of this page, and comes back when a line matches.</p>
      {mats.map((m) => <MaterialEditor key={m.id} m={m} usedBy={linesUsing(m, analysis?.lines ?? [])} shares={sharingIdentity(m, mats)} dict={dict} ncs={ncs} threshold={project.coverageThreshold ?? DEFAULT_COVERAGE_THRESHOLD} assessor={project.assessorName} replace={(next) => update({ materials: project.materials.map((x) => (x.id === m.id ? next : x)) })} set={(p) => set(m.id, p)} remove={() => update({ materials: project.materials.filter((x) => x.id !== m.id) })} analysis={analysis} />)}
      <details>
        <summary>Archived materials ({project.archive.length})</summary>
        <p className="muted">Entries the current formula does not use, kept with their CAS, identity status and confirmation, supplier, documents with dates, SDS data and compositions. A pasted or typed line with the same name, alias or CAS brings an entry back by itself. Nothing is deleted without a click.</p>
        {project.archive.length === 0 ? <p>The archive is empty.</p> : (
          <>
            <table>
              <thead><tr><th>Material</th><th>Type</th><th>CAS</th><th>Identity</th><th>Supplier</th><th className="num">Documents received</th><th>Composition</th><th>Actions</th></tr></thead>
              <tbody>
                {project.archive.map((m) => {
                  const need = requiredDocs(m.type);
                  const got = need.filter((k) => ['received', 'reviewed'].includes(m.documents.find((d) => d.kind === k)?.status ?? 'missing')).length;
                  const c = m.type === 'single' ? null : compositionStatus(m, project.coverageThreshold ?? DEFAULT_COVERAGE_THRESHOLD);
                  return (
                    <tr key={m.id}>
                      <td>{m.name}{m.aliases.length > 0 && <div className="muted">also: {m.aliases.join(', ')}</div>}</td>
                      <td>{m.type}</td><td><CasTag m={m} /></td><td><IdentityTag m={m} /></td><td>{m.supplier ?? '–'}</td>
                      <td className="num">{got} of {need.length}</td>
                      <td>{c ? `${c.state}, ${(c.coverage.typical * 100).toFixed(0)} % listed` : '–'}</td>
                      <td>
                        <AddToFormula name={m.name} defaultDilution={m.defaultDilution ? m.defaultDilution * 100 : 100} onAdd={addLine} label="Restore" />{' '}
                        <button className="btn sec" onClick={() => update({ archive: project.archive.filter((x) => x.id !== m.id) })} aria-label={`Delete permanently: ${m.name}`}>Delete permanently</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="muted">Restore asks for a dilution and a weight and adds the material to the formula as a new line: the library only shows what the formula uses.</p>
            {confirmAll_
              ? <div className="banner fail" role="alertdialog" aria-label="Delete all archived materials"><b>Delete all {project.archive.length} archived materials permanently?</b> Their supplier data, documents, SDS data and compositions are lost. <button className="btn" onClick={() => { update({ archive: [] }); setConfirmAll(false); }}>Yes, delete all archived</button> <button className="btn sec" onClick={() => setConfirmAll(false)}>Cancel</button></div>
              : <button className="btn sec" onClick={() => setConfirmAll(true)}>Delete all archived</button>}
          </>
        )}
      </details>
    </>
  );
}

function CompTag({ m, threshold }: { m: MaterialRecord; threshold: number }) {
  if (m.type === 'single') return null;
  const c = compositionStatus(m, threshold);
  if (c.state === 'accepted') return <span className="tag ok">COMPOSITION ACCEPTED {(c.coverage.typical * 100).toFixed(0)} %</span>;
  if (c.state === 'none') return null;
  return <span className="tag warn">{c.state === 'incomplete' ? 'INCOMPLETE' : 'NOT ACCEPTED'} {(c.coverage.typical * 100).toFixed(0)} %</span>;
}

function MaterialEditor({ m, set, remove, analysis, dict, replace, ncs, threshold, assessor, usedBy, shares }: { usedBy: string[]; shares: ReturnType<typeof sharingIdentity>; threshold: number; assessor: string; m: MaterialRecord; set: (p: Partial<MaterialRecord>) => void; remove: () => void; analysis: Analysis | null; dict: Dictionary | null; replace: (next: MaterialRecord) => void; ncs: NcsRecord[] }) {
  const st = materialStatus(m);
  const lineCount = analysis?.lines.filter((l) => [m.name, ...m.aliases].includes(l.name)).length ?? 0;
  return (
    <details>
      <summary>
        {m.name} <IdentityTag m={m} /> <CompTag m={m} threshold={threshold} /> {st.gaps === 0 ? <span className="tag ok">COMPLETE</span> : <span className="tag warn">{st.gaps} GAP{st.gaps > 1 ? 'S' : ''}</span>}
        <span className="muted"> · {m.type}{lineCount ? '' : ' · not in current formula'}</span> <CasTag m={m} />
      </summary>
      <p className="muted">Used by {usedBy.length} formula line{usedBy.length === 1 ? '' : 's'}: {usedBy.join(', ') || 'none'}.</p>
      {shares && <p className="banner warn" role="note">Shares {shares.label} with {shares.others.map((o) => `"${o.name}"`).join(', ')}. It is the same substance but a separate entry, because the name or the supplier differs. Both lines count in every sum. Check that this is meant, and enter the supplier for each.</p>}
      <IdentityPanel key={`${m.id}:${m.cas ?? ''}:${m.identity?.status ?? ''}`} m={m} dict={dict} replace={replace} />
      <div className="row">
        <label className="f">Type
          <select value={m.type} onChange={(e) => set({ type: e.target.value as MaterialType })}>
            <option value="single">Single molecule</option><option value="natural">Natural complex substance</option><option value="mixture">Mixture / captive</option><option value="base">Base</option>
          </select>
        </label>
        <label className="f">Supplier<input value={m.supplier ?? ''} onChange={(e) => set({ supplier: e.target.value || undefined })} /></label>
        <label className="f">INCI<input value={m.inci ?? ''} onChange={(e) => set({ inci: e.target.value || undefined })} /></label>
        <label className="f">Aliases (comma separated)<input value={m.aliases.join(', ')} onChange={(e) => set({ aliases: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} /></label>
      </div>
      {m.type !== 'single' && <NcsPanel m={m} records={ncs} set={set} />}
      {(m.type !== 'single' || m.constituents.length > 0) && <CompositionPanel m={m} dict={dict} set={set} threshold={threshold} assessor={assessor} />}
      <h3 style={{ fontSize: 14, margin: '10px 0 4px' }}>Supplier documents</h3>
      <div className="row">
        {requiredDocs(m.type).map((k) => {
          const d = m.documents.find((x) => x.kind === k);
          return (
            <label key={k} className="f">{DOC_LABEL[k]}
              <select value={d?.status === 'not-applicable' ? 'missing' : d?.status ?? 'missing'} onChange={(e) => set({ documents: setDocStatus(m, k, e.target.value as DocStatus, new Date().toISOString().slice(0, 10)).documents })}>
                {(['missing', 'requested', 'received', 'reviewed'] as DocStatus[]).map((x) => <option key={x} value={x}>{DOC_STATUS_LABEL[x]}</option>)}
              </select>
            </label>
          );
        })}
      </div>
      <button className="btn sec" onClick={remove}>Remove this entry (an automatic one is made again from the formula)</button>
    </details>
  );
}
