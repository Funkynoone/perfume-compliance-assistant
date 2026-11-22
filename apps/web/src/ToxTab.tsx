import { useState } from 'react';
import {
  SCCS_DEFAULTS, STUDY_DURATION_LABEL, STUDY_ROUTES, TTC_CRITERIA, TTC_EXCLUSIONS, TTC_LIMITS, TTC_SOURCE, TTC_THRESHOLDS, normaliseUnit, parseToxTable, toxProgress, validateToxEntry, validateTtc,
  type CramerClass, type DermalAbsEntry, type ExposureSettings, type InhalationEntry, type MosRow, type OralAbsorptionBasis, type PodType, type StudyDuration, type StudyRoute, type ToxEntry, type ToxProgress, type TtcEntry,
} from '@pc/engine';
import type { Analysis, Project } from './analysis';
import { EXPOSURE_SOURCES, citationFor, type ExposureSource } from './exposureSources';

const fmt = (x: number | undefined, d = 3) => (x === undefined ? '–' : x.toPrecision(d));
const today = () => new Date().toISOString().slice(0, 10);
const RIFM = 'https://fragrancematerialsafetyresource.elsevier.com';

const PROGRESS_LABEL: Record<ToxProgress, { text: string; cls: 'ok' | 'warn' | 'fail' }> = {
  'not-started': { text: 'NOT STARTED', cls: 'fail' },
  read: { text: 'READ', cls: 'warn' },
  'value-entered': { text: 'VALUE ENTERED', cls: 'warn' },
  confirmed: { text: 'ASSESSOR CONFIRMED', cls: 'ok' },
};

export function ToxTab({ project, update, analysis: a }: { project: Project; update: (p: Partial<Project>) => void; analysis: Analysis | null }) {
  const x = project.exposure;
  const setX = (patch: Partial<ExposureSettings>) => update({ exposure: { ...x, ...patch } });
  const setSrc = (k: keyof ExposureSettings['sources'], v: string) => setX({ sources: { ...x.sources, [k]: v } });
  const saveTox = (e: ToxEntry) => update({ tox: [...project.tox.filter((t) => t.cas !== e.cas), e] });
  const delTox = (cas: string) => update({ tox: project.tox.filter((t) => t.cas !== cas) });
  const saveDaa = (e: DermalAbsEntry) => update({ dermalAbs: [...(project.dermalAbs ?? []).filter((t) => t.cas !== e.cas), e] });
  const delDaa = (cas: string) => update({ dermalAbs: (project.dermalAbs ?? []).filter((t) => t.cas !== cas) });
  const saveInh = (e: InhalationEntry) => update({ inhalation: [...(project.inhalation ?? []).filter((t) => t.cas !== e.cas), e] });
  const delInh = (cas: string) => update({ inhalation: (project.inhalation ?? []).filter((t) => t.cas !== cas) });
  const saveTtc = (e: TtcEntry) => update({ ttc: [...project.ttc.filter((t) => t.cas !== e.cas), e] });
  const delTtc = (cas: string) => update({ ttc: project.ttc.filter((t) => t.cas !== cas) });
  const markRead = (cas: string, on: boolean) => { const { [cas]: _gone, ...rest } = project.toxRead; update({ toxRead: on ? { ...rest, [cas]: today() } : rest }); };

  const [seq, setSeq] = useState(0);
  const [paste, setPaste] = useState('');
  const [pasteMsg, setPasteMsg] = useState<string[]>([]);
  const rows = a?.mos ?? [];
  const casList = rows.map((r) => r.cas);

  const applySource = (s: ExposureSource) => {
    const sources = { ...x.sources };
    const patch: Partial<ExposureSettings> = {};
    if (s.fills.dailyAmountG !== undefined) { patch.dailyAmountG = s.fills.dailyAmountG; sources.dailyAmountG = citationFor(s, 'dailyAmountG'); }
    if (s.fills.retention !== undefined) { patch.retention = s.fills.retention; sources.retention = citationFor(s, 'retention'); }
    update({ exposure: { ...x, ...patch, sources }, exposureSourceId: s.id });
  };
  const citeOnly = (s: ExposureSource) => { setSrc('dailyAmountG', citationFor(s, 'dailyAmountG')); update({ exposureSourceId: s.id }); };

  const field = (label: string, key: 'dailyAmountG' | 'retention' | 'absorption' | 'bodyWeightKg' | 'targetMos', scale = 1, unit = '') => (
    <div className="row" style={{ alignItems: 'start' }}>
      <label className="f" style={{ width: 190 }}>{label} {unit}
        <input type="number" step="any" min="0" value={x[key] === undefined ? '' : +(x[key]! * scale).toFixed(6)} onChange={(e) => setX({ [key]: e.target.value === '' ? undefined : Number(e.target.value) / scale })} />
      </label>
      <label className="f" style={{ flex: 1, minWidth: 260 }}>Source (document, table, page)
        <input value={x.sources[key]} onChange={(e) => setSrc(key, e.target.value)} />
      </label>
    </div>
  );

  const counts = (['not-started', 'read', 'value-entered', 'confirmed'] as ToxProgress[]).map((s) => [s, casList.filter((c) => toxProgress(c, project.tox, project.ttc, project.toxRead) === s).length] as const);
  const next = casList[seq % Math.max(casList.length, 1)];
  const openNext = async () => {
    if (!next) return;
    try { await navigator.clipboard.writeText(next); } catch { /* clipboard blocked: the CAS is shown on the page */ }
    window.open(RIFM, 'rifm-window');
    setSeq(seq + 1);
  };
  const readTable = () => {
    const r = parseToxTable(paste, casList);
    if (r.entries.length) update({ tox: [...project.tox.filter((t) => !r.entries.some((e) => e.cas === t.cas)), ...r.entries] });
    setPasteMsg([`${r.entries.length} value(s) saved as unconfirmed.`, ...r.errors, ...(r.ignoredCas.length ? [`Ignored (not in this formula): ${r.ignoredCas.join(', ')}`] : [])]);
  };

  return (
    <>
      <h2>Exposure settings</h2>
      <p className="muted">Every number needs a citation. The SCCS Notes of Guidance have no fine fragrance row for the daily amount (Tables 3A and 3B have none), so the daily amount stays empty, and with it every margin of safety, until the assessor picks a source below or types her own value with its citation. The software does not rank the sources.</p>
      <h3 style={{ fontSize: 15 }}>Published figures to choose from</h3>
      {EXPOSURE_SOURCES.map((s) => (
        <details key={s.id} open={project.exposureSourceId === s.id}>
          <summary>
            <span className={`tag ${s.kind === 'analogy' ? 'warn' : s.kind === 'to-read' ? 'warn' : 'ok'}`}>{{ direct: 'DIRECT', analogy: 'ANALOGY', partial: 'PARTIAL', 'to-read': 'TO READ' }[s.kind]}</span> {s.title}
            {project.exposureSourceId === s.id && <> <span className="tag ok">SELECTED</span></>}
          </summary>
          <p><b>Citation:</b> {s.citation}</p>
          <p><b>Covers:</b> {s.covers}</p>
          <ul>{s.numbers.map((n, i) => <li key={i}>{n}</li>)}</ul>
          <p><b>Limitations:</b></p>
          <ul>{s.limitations.map((n, i) => <li key={i}>{n}</li>)}</ul>
          <div className="row">
            {(s.fills.dailyAmountG !== undefined || s.fills.retention !== undefined)
              ? <button className="btn" onClick={() => applySource(s)}>Use these figures ({[s.fills.dailyAmountG !== undefined && `${s.fills.dailyAmountG} g/day`, s.fills.retention !== undefined && `retention ${s.fills.retention}`].filter(Boolean).join(', ')})</button>
              : s.kind !== 'to-read' && <button className="btn sec" onClick={() => citeOnly(s)}>Cite this source for the daily amount I enter</button>}
          </div>
        </details>
      ))}
      <h3 style={{ fontSize: 15, marginTop: 14 }}>Your values and citations</h3>
      {field('Daily amount applied', 'dailyAmountG', 1, '(g/day)')}
      {field('Retention factor', 'retention', 1, '(0 to 1)')}
      {field('Dermal absorption', 'absorption', 100, '(%)')}
      {field('Body weight', 'bodyWeightKg', 1, '(kg)')}
      {field('Target MoS', 'targetMos', 1)}
      <button className="btn sec" onClick={() => setX({ ...SCCS_DEFAULTS, dailyAmountG: x.dailyAmountG, sources: { ...SCCS_DEFAULTS.sources, dailyAmountG: x.sources.dailyAmountG } })}>Reset body weight, absorption, retention and target to the SCCS defaults</button>
      <details>
        <summary>Optional: dermal exposure from a measured absorption (equation 4) and the dermal fraction of an ethanol-based spray</summary>
        <p className="muted">Equation (4) of the Notes of Guidance (p.42 to 44) is used for a substance only when you enter its measured dermal absorption below. It needs the skin surface area and the number of applications per day, each with a source. The spray fraction multiplies the percentage method only, and is off unless you tick it.</p>
        <div className="row">
          <label className="f">Skin surface area (cm2)<input type="number" step="any" min="0" value={x.dermalStudy?.ssaCm2 ?? ''} onChange={(e) => setX({ dermalStudy: { ...x.dermalStudy, ssaCm2: e.target.value === '' ? undefined : Number(e.target.value), ssaSource: x.dermalStudy?.ssaSource ?? '', perDaySource: x.dermalStudy?.perDaySource ?? '' } })} /></label>
          <label className="f" style={{ flex: 1, minWidth: 220 }}>Source<input value={x.dermalStudy?.ssaSource ?? ''} onChange={(e) => setX({ dermalStudy: { ...x.dermalStudy, ssaSource: e.target.value, perDaySource: x.dermalStudy?.perDaySource ?? '' } })} /></label>
          <label className="f">Applications per day<input type="number" step="any" min="0" value={x.dermalStudy?.perDay ?? ''} onChange={(e) => setX({ dermalStudy: { ...x.dermalStudy, perDay: e.target.value === '' ? undefined : Number(e.target.value), ssaSource: x.dermalStudy?.ssaSource ?? '', perDaySource: x.dermalStudy?.perDaySource ?? '' } })} /></label>
          <label className="f" style={{ flex: 1, minWidth: 220 }}>Source<input value={x.dermalStudy?.perDaySource ?? ''} onChange={(e) => setX({ dermalStudy: { ...x.dermalStudy, ssaSource: x.dermalStudy?.ssaSource ?? '', perDaySource: e.target.value } })} /></label>
        </div>
        <label className="f" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', margin: '6px 0' }}>
          <input type="checkbox" checked={!!x.sprayFraction} onChange={(e) => setX({ sprayFraction: e.target.checked ? { value: 0.235, source: 'SCCS Notes of Guidance 12th rev., Table 3A, footnote 3, p.27 (Steiling et al., 2012): dermal fraction of an ethanol-based spray' } : undefined })} /> Multiply the SED by the dermal fraction of an ethanol-based spray (23.5 %)
        </label>
        {x.sprayFraction && <label className="f">Source<input value={x.sprayFraction.source} onChange={(e) => setX({ sprayFraction: { value: x.sprayFraction!.value, source: e.target.value } })} /></label>}
      </details>
      {a && a.exposureIssues.map((m) => <div key={m} className="banner warn">{m}</div>)}

      <h2>Toxicology: one row per substance</h2>
      <div className="cards">
        {counts.map(([s, n]) => <div key={s} className="card">{PROGRESS_LABEL[s].text.toLowerCase()}<b>{n}</b></div>)}
      </div>
      <div className="row">
        <button className="btn" onClick={openNext} disabled={!next}>Open RIFM for the next substance and copy its CAS</button>
        {next && <span>Next: <b>{next}</b> ({(seq % casList.length) + 1} of {casList.length}) <span className="muted">· the RIFM site opens in one reused window, paste the CAS in its search box, read it yourself, then tick "read" below. Opening all links at once would be blocked by the browser.</span></span>}
      </div>
      <details>
        <summary>Paste a table of points of departure you prepared yourself</summary>
        <p className="muted">Columns in this order, tab, semicolon or comma separated: CAS, type (NOAEL, LOAEL or BMDL), value, unit (mg/kg bw/day only), species, route (oral, dermal or inhalation), source document, page, and optionally study duration (90-day, 28-day, chronic, reproductive, other) and dosing days per week. Values are saved unconfirmed with your citation; rows with a problem are listed and not saved.</p>
        <textarea style={{ minHeight: 100 }} aria-label="PoD table" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'78-70-6\tNOAEL\t117\tmg/kg bw/day\tRat\toral\tYour citation\t12'} />
        <button className="btn" onClick={readTable}>Read this table</button>
        {pasteMsg.map((m, i) => <div key={i} className={i === 0 ? 'muted' : 'banner warn'}>{m}</div>)}
      </details>

      <p className="muted">SED = level in product × daily amount × 1000 × retention × absorption ÷ body weight. MoS = adjusted PoDsys ÷ SED (NoG 3-5.1.3, p.89). An oral PoD is converted to an internal dose with the default 50 % oral absorption, then corrected for the dosing days, a LOAEL and a 28-day study. "PoD needed" is the adjusted PoDsys that reaches the target MoS. A dermal or inhalation study gets no margin of safety until you enter the internal dose yourself (the guidance does not say how to convert it). Substances without a PoD are "needs data", never a pass. TTC is a screen, never a pass. Inhalation exposure is not calculated: you may record your own SEDinh per substance.</p>
      {a && rows.length === 0 && <p>No identified substances yet.</p>}
      {rows.map((r) => (
        <SubstanceRow key={r.cas} r={r} project={project}
          onSavePod={saveTox} onDeletePod={() => delTox(r.cas)} onSaveTtc={saveTtc} onDeleteTtc={() => delTtc(r.cas)} onSaveDaa={saveDaa} onDeleteDaa={() => delDaa(r.cas)} onSaveInh={saveInh} onDeleteInh={() => delInh(r.cas)} onRead={(on) => markRead(r.cas, on)} />
      ))}
      <p className="muted">PoD sources, in the order an assessor would look: RIFM safety assessments, SCCS opinions, ECHA REACH dossiers, CIR reports, EFSA/JECFA, TTC by Cramer class, then in silico prediction with justification. The app stores a link and your typed value only: it does not read or summarise RIFM text.</p>
    </>
  );
}

function statusTag(r: MosRow) {
  const prov = r.provisional ? ' · PROVISIONAL' : '';
  if (r.status === 'pass') return <span className="tag ok">PASS{prov}</span>;
  if (r.status === 'fail') return <span className="tag fail">FAIL{prov}</span>;
  if (r.status === 'ttc-below') return <span className="tag warn">BELOW TTC, SCREEN ONLY{prov}</span>;
  if (r.status === 'ttc-above') return <span className="tag fail">ABOVE TTC{prov}</span>;
  if (r.status === 'needs-decision') return <span className="tag warn">NEEDS ASSESSOR DECISION</span>;
  if (r.status === 'needs-data') return <span className="tag warn">NEEDS DATA</span>;
  return <span className="tag warn">SET EXPOSURE</span>;
}

function SubstanceRow({ r, project, onSavePod, onDeletePod, onSaveTtc, onDeleteTtc, onSaveDaa, onDeleteDaa, onSaveInh, onDeleteInh, onRead }: {
  r: MosRow & { identityUnverified?: boolean }; project: Project; onSavePod: (e: ToxEntry) => void; onDeletePod: () => void; onSaveTtc: (e: TtcEntry) => void; onDeleteTtc: () => void; onSaveDaa: (e: DermalAbsEntry) => void; onDeleteDaa: () => void; onSaveInh: (e: InhalationEntry) => void; onDeleteInh: () => void; onRead: (on: boolean) => void;
}) {
  const entry = project.tox.find((t) => t.cas === r.cas);
  const ttcEntry = project.ttc.find((t) => t.cas === r.cas);
  const progress = toxProgress(r.cas, project.tox, project.ttc, project.toxRead);
  const read = !!project.toxRead[r.cas];
  const daaEntry = (project.dermalAbs ?? []).find((t) => t.cas === r.cas);
  const inhEntry = (project.inhalation ?? []).find((t) => t.cas === r.cas);
  const [daa, setDaa] = useState<Partial<DermalAbsEntry>>({ ...daaEntry });
  const [inh, setInh] = useState<Partial<InhalationEntry>>({ ...inhEntry });
  const [eerrs, setEerrs] = useState<string[]>([]);
  // an earlier entry has no stated route: the form opens on the route it was read as, still unconfirmed until the assessor saves it
  const [d, setD] = useState<Partial<ToxEntry> & { unit: string }>({ podType: 'NOAEL', unit: 'mg/kg bw/day', ...entry, studyRoute: entry?.routeConfirmed === false || !entry?.studyRoute ? entry ? r.route : undefined : entry.studyRoute });
  const [errs, setErrs] = useState<string[]>([]);
  const [t, setT] = useState<Partial<TtcEntry>>({ ...ttcEntry });
  const [terrs, setTerrs] = useState<string[]>([]);
  const savePod = () => {
    const e = validateToxEntry(d, d.unit);
    setErrs(e);
    if (e.length) return;
    const { unit: _u, ...rest } = d;
    onSavePod({ ...(rest as ToxEntry), cas: r.cas, routeConfirmed: true, enteredOn: entry?.enteredOn ?? today(), assessorConfirmed: !!d.assessorConfirmed });
  };
  const saveEvidence = () => {
    const errs2: string[] = [];
    if (daa.daaUgPerCm2 !== undefined || daa.source) {
      if (!(daa.daaUgPerCm2! > 0)) errs2.push('Dermal absorption must be greater than 0 ug/cm2.');
      if (!daa.source?.trim()) errs2.push('Dermal absorption needs its source.');
    }
    if (inh.sedInhMgPerKgBwDay !== undefined || inh.source) {
      if (!(inh.sedInhMgPerKgBwDay! > 0)) errs2.push('SEDinh must be greater than 0 mg/kg bw/day.');
      if (!inh.source?.trim()) errs2.push('SEDinh needs its source: how you calculated it.');
    }
    setEerrs(errs2);
    if (errs2.length) return;
    if (daa.daaUgPerCm2 !== undefined) onSaveDaa({ cas: r.cas, daaUgPerCm2: daa.daaUgPerCm2, source: daa.source!, enteredOn: daaEntry?.enteredOn ?? today(), assessorConfirmed: !!daa.assessorConfirmed });
    if (inh.sedInhMgPerKgBwDay !== undefined) onSaveInh({ cas: r.cas, sedInhMgPerKgBwDay: inh.sedInhMgPerKgBwDay, source: inh.source!, enteredOn: inhEntry?.enteredOn ?? today() });
  };
  const saveTtc = () => {
    const e = validateTtc(t);
    setTerrs(e);
    if (e.length) return;
    onSaveTtc({ ...(t as TtcEntry), cas: r.cas, enteredOn: ttcEntry?.enteredOn ?? today(), assessorConfirmed: !!t.assessorConfirmed });
  };
  const P = PROGRESS_LABEL[progress];
  return (
    <details>
      <summary>
        <span className={`tag ${P.cls}`}>{P.text}</span> {r.materials.join(' + ')} <span className="muted">· CAS {r.cas}{r.identityUnverified ? <> <span className="tag warn">UNVERIFIED</span></> : null} · {(r.level * 100).toFixed(4)} % · SED {fmt(r.sed)} mg/kg bw/d · PoD needed {fmt(r.podNeeded)} · MoS {r.mos === undefined && r.status === 'needs-decision' ? 'not calculated' : fmt(r.mos, 4)}{r.ttcRatio !== undefined ? ` · SED/TTC ${fmt(r.ttcRatio, 3)}` : ''}</span> {statusTag(r)}
      </summary>
      <div className="row">
        <a href={RIFM} target="_blank" rel="noreferrer">Open RIFM Fragrance Material Safety Resource</a>
        <span className="muted">(search for CAS {r.cas}; read it yourself and cite the page)</span>
        <label className="f" style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={read} onChange={(e) => onRead(e.target.checked)} /> I have read the literature for this substance{read ? ` (${project.toxRead[r.cas]})` : ''}</label>
      </div>

      <h4 style={{ margin: '10px 0 4px' }}>Point of departure</h4>
      <div className="row">
        <label className="f">PoD type<select value={d.podType} onChange={(e) => setD({ ...d, podType: e.target.value as PodType })}><option>NOAEL</option><option>LOAEL</option><option>BMDL</option></select></label>
        <label className="f">Value<input type="number" step="any" min="0" value={d.value ?? ''} onChange={(e) => setD({ ...d, value: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
        <label className="f">Unit<input value={d.unit} onChange={(e) => setD({ ...d, unit: e.target.value })} aria-invalid={normaliseUnit(d.unit) === null} /></label>
        <label className="f">Species<input value={d.species ?? ''} onChange={(e) => setD({ ...d, species: e.target.value })} /></label>
        <label className="f">Route of the study (required)
          <select value={d.studyRoute ?? ''} onChange={(e) => setD({ ...d, studyRoute: (e.target.value || undefined) as StudyRoute | undefined })}>
            <option value="">choose…</option>
            {STUDY_ROUTES.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <label className="f">Study duration (required)
          <select value={d.studyDuration ?? ''} onChange={(e) => setD({ ...d, studyDuration: (e.target.value || undefined) as StudyDuration | undefined })}>
            <option value="">choose…</option>
            {(Object.keys(STUDY_DURATION_LABEL) as StudyDuration[]).map((k) => <option key={k} value={k}>{STUDY_DURATION_LABEL[k]}</option>)}
          </select>
        </label>
        <label className="f">Dosing days per week<input type="number" min="1" max="7" step="any" value={d.dosingDaysPerWeek ?? ''} onChange={(e) => setD({ ...d, dosingDaysPerWeek: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
      </div>
      {entry && entry.routeConfirmed === false && <div className="banner warn">Route not confirmed: this entry was saved before the route was recorded and is read as {r.route}. Choose the route of the study and save to confirm it.</div>}
      {d.studyRoute && d.studyRoute !== 'oral' && <div className="banner warn">The guidance does not say how to turn a {d.studyRoute} study into an internal dose, so no margin of safety is calculated from it. Enter the internal dose (PoDsys) below with its source and justification, or leave it for the assessor.</div>}
      {d.podType === 'LOAEL' && (
        <div className="row">
          <label className="f">LOAEL factor (3 by default, up to 10)<input type="number" min="1" max="10" step="any" value={d.loaelFactor ?? ''} placeholder="3" onChange={(e) => setD({ ...d, loaelFactor: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
          <label className="f" style={{ flex: 1, minWidth: 240 }}>Justification (required above 3)<input value={d.factorJustification ?? ''} onChange={(e) => setD({ ...d, factorJustification: e.target.value })} /></label>
        </div>
      )}
      {(d.studyRoute ?? 'oral') === 'oral' && (
        <div className="row">
          <label className="f">Oral absorption, if known (0 to 1)<input type="number" min="0" max="1" step="any" value={d.oralAbsorption ?? ''} placeholder="default 0.5" onChange={(e) => setD({ ...d, oralAbsorption: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
          <label className="f">Basis
            <select value={d.oralAbsorptionBasis ?? ''} onChange={(e) => setD({ ...d, oralAbsorptionBasis: (e.target.value || undefined) as OralAbsorptionBasis | undefined })}>
              <option value="">none</option>
              <option value="measured">measured</option>
              <option value="poor-bioavailability">evidence of poor oral bioavailability (10 %)</option>
            </select>
          </label>
          <label className="f" style={{ flex: 1, minWidth: 240 }}>Source of the absorption value<input value={d.oralAbsorptionSource ?? ''} onChange={(e) => setD({ ...d, oralAbsorptionSource: e.target.value })} /></label>
        </div>
      )}
      <details open={!!d.podSysOverride}>
        <summary>Internal dose (PoDsys) entered by the assessor, for any route</summary>
        <p className="muted">When you enter the internal dose yourself, it replaces the absorption step; the dosing days, the LOAEL factor and the 28-day factor still apply to it. The margin of safety stays provisional until you tick that you confirm it.</p>
        <div className="row">
          <label className="f">PoDsys (mg/kg bw/day)<input type="number" step="any" min="0" value={d.podSysOverride?.value ?? ''} onChange={(e) => setD({ ...d, podSysOverride: e.target.value === '' ? undefined : { value: Number(e.target.value), source: d.podSysOverride?.source ?? '', justification: d.podSysOverride?.justification ?? '', assessorConfirmed: !!d.podSysOverride?.assessorConfirmed } })} /></label>
          <label className="f" style={{ flex: 1, minWidth: 240 }}>Source (citation, page)<input disabled={!d.podSysOverride} value={d.podSysOverride?.source ?? ''} onChange={(e) => setD({ ...d, podSysOverride: { ...d.podSysOverride!, source: e.target.value } })} /></label>
        </div>
        <label className="f">Written justification (how the internal dose was derived)<textarea style={{ minHeight: 60 }} disabled={!d.podSysOverride} value={d.podSysOverride?.justification ?? ''} onChange={(e) => setD({ ...d, podSysOverride: { ...d.podSysOverride!, justification: e.target.value } })} /></label>
        <label className="f" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', margin: '6px 0' }}>
          <input type="checkbox" disabled={!d.podSysOverride} checked={!!d.podSysOverride?.assessorConfirmed} onChange={(e) => setD({ ...d, podSysOverride: { ...d.podSysOverride!, assessorConfirmed: e.target.checked } })} /> I confirm this internal dose (only the assessor ticks this)
        </label>
      </details>
      <div className="row">
        <label className="f" style={{ flex: 1, minWidth: 240 }}>Source document (required)<input value={d.sourceDocument ?? ''} onChange={(e) => setD({ ...d, sourceDocument: e.target.value })} /></label>
        <label className="f">Page<input value={d.page ?? ''} onChange={(e) => setD({ ...d, page: e.target.value })} /></label>
        <label className="f">Year<input type="number" value={d.year ?? ''} onChange={(e) => setD({ ...d, year: e.target.value ? Number(e.target.value) : undefined })} /></label>
        <label className="f">Re-check by<input type="date" value={d.recheckBy ?? ''} onChange={(e) => setD({ ...d, recheckBy: e.target.value || undefined })} /></label>
      </div>
      <label className="f">Link<input value={d.link ?? ''} onChange={(e) => setD({ ...d, link: e.target.value })} /></label>
      <label className="f">Notes<input value={d.notes ?? ''} onChange={(e) => setD({ ...d, notes: e.target.value })} /></label>
      <label className="f" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', margin: '8px 0' }}>
        <input type="checkbox" checked={!!d.assessorConfirmed} onChange={(e) => setD({ ...d, assessorConfirmed: e.target.checked })} /> Confirmed by the assessor (only she ticks this)
      </label>
      {errs.map((e) => <div key={e} className="banner fail" role="alert">{e}</div>)}
      <div className="row"><button className="btn" onClick={savePod}>Save PoD</button>{entry && <button className="btn sec" onClick={onDeletePod}>Delete PoD</button>}</div>

      <details>
        <summary>Optional: measured dermal absorption (equation 4) and inhalation exposure (SEDinh) for this substance</summary>
        <p className="muted">Dermal absorption in ug/cm2 from an in-use assay switches the SED of this substance to equation (4) once the skin surface area and applications per day are set above. Inhalation exposure is not modelled by the software: if you calculated SEDinh yourself, record it here with how; it is shown in the documents and used in no margin of safety.</p>
        <div className="row">
          <label className="f">Dermal absorption (ug/cm2)<input type="number" step="any" min="0" value={daa.daaUgPerCm2 ?? ''} onChange={(e) => setDaa({ ...daa, daaUgPerCm2: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
          <label className="f" style={{ flex: 1, minWidth: 240 }}>Source<input value={daa.source ?? ''} onChange={(e) => setDaa({ ...daa, source: e.target.value })} /></label>
          <label className="f" style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={!!daa.assessorConfirmed} onChange={(e) => setDaa({ ...daa, assessorConfirmed: e.target.checked })} /> Confirmed by the assessor</label>
        </div>
        <div className="row">
          <label className="f">SEDinh (mg/kg bw/day)<input type="number" step="any" min="0" value={inh.sedInhMgPerKgBwDay ?? ''} onChange={(e) => setInh({ ...inh, sedInhMgPerKgBwDay: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
          <label className="f" style={{ flex: 1, minWidth: 240 }}>Source (how it was calculated)<input value={inh.source ?? ''} onChange={(e) => setInh({ ...inh, source: e.target.value })} /></label>
        </div>
        {eerrs.map((e) => <div key={e} className="banner fail" role="alert">{e}</div>)}
        <div className="row">
          <button className="btn" onClick={saveEvidence}>Save</button>
          {daaEntry && <button className="btn sec" onClick={() => { onDeleteDaa(); setDaa({}); }}>Delete dermal absorption</button>}
          {inhEntry && <button className="btn sec" onClick={() => { onDeleteInh(); setInh({}); }}>Delete SEDinh</button>}
        </div>
      </details>

      <details>
        <summary>Threshold of toxicological concern (TTC), only if no PoD can be found</summary>
        <p className="muted">{TTC_SOURCE}.</p>
        <ul>{TTC_LIMITS.map((l, i) => <li key={i}>{l}</li>)}</ul>
        <p><b>The criteria to confirm</b> (p.92):</p>
        <ol>{TTC_CRITERIA.map((c, i) => <li key={i}>{c}</li>)}</ol>
        <p><b>Not for</b> (p.91, EFSA categories quoted by the SCCS): {TTC_EXCLUSIONS.join('; ')}.</p>
        <div className="row">
          <label className="f">Cramer class (no default)
            <select value={t.cramer ?? ''} onChange={(e) => setT({ ...t, cramer: (e.target.value || undefined) as CramerClass | undefined })}>
              <option value="">choose…</option>
              {(Object.keys(TTC_THRESHOLDS) as CramerClass[]).map((k) => <option key={k} value={k}>{TTC_THRESHOLDS[k].label}</option>)}
            </select>
          </label>
        </div>
        <label className="f">Justification for the class (required)
          <textarea style={{ minHeight: 60 }} value={t.justification ?? ''} onChange={(e) => setT({ ...t, justification: e.target.value })} />
        </label>
        <label className="f" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', margin: '6px 0' }}>
          <input type="checkbox" checked={!!t.criteriaConfirmed} onChange={(e) => setT({ ...t, criteriaConfirmed: e.target.checked })} /> I confirm the five criteria and that this substance is not in an excluded chemical class
        </label>
        <label className="f" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', margin: '6px 0' }}>
          <input type="checkbox" checked={!!t.assessorConfirmed} onChange={(e) => setT({ ...t, assessorConfirmed: e.target.checked })} /> Confirmed by the assessor
        </label>
        {terrs.map((e) => <div key={e} className="banner fail" role="alert">{e}</div>)}
        <div className="row"><button className="btn" onClick={saveTtc}>Save TTC choice</button>{ttcEntry && <button className="btn sec" onClick={onDeleteTtc}>Delete TTC choice</button>}</div>
      </details>
    </details>
  );
}
