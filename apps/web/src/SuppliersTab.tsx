import { useMemo, useState } from 'react';
import {
  DOC_LABEL, DOC_STATUS_LABEL, buildSupplierRequests, captureSds, compositionToConstituents, identityVerified, markRequested, parseSdsComposition, requestToText, requestsToCsv,
  requiredDocs, setDocStatus, type DocKind, type DocStatus, type MaterialRecord,
} from '@pc/engine';
import type { Analysis, Project } from './analysis';
import { deleteAttachment, getAttachment, putAttachment } from './store';
import { download } from './writers';

const today = () => new Date().toISOString().slice(0, 10);
const STATUSES: DocStatus[] = ['missing', 'requested', 'received', 'reviewed'];

export function SuppliersTab({ project, update, analysis }: { project: Project; update: (p: Partial<Project>) => void; analysis: Analysis | null }) {
  const mats = useMemo(() => analysis?.formulaMaterials ?? [], [analysis]);
  const [includeRequested, setIncludeRequested] = useState(false);
  const [notice, setNotice] = useState('');
  const sender = project.sender ?? { name: '', company: '' };
  const requests = useMemo(
    () => buildSupplierRequests(mats, { sender: sender.name || '[your name]', company: sender.company || '[your company]', includeRequested }),
    [mats, sender.name, sender.company, includeRequested],
  );
  const setMaterial = (next: MaterialRecord) => update({ materials: project.materials.map((x) => (x.id === next.id ? next : x)) });
  if (!analysis || !mats.length) return <p>Paste a formula first. The request pack covers the materials used in the formula.</p>;
  const verified = mats.filter(identityVerified).length;

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setNotice('Copied.'); } catch { setNotice('Copying was blocked: select the text in the box and copy it by hand.'); }
  };

  return (
    <>
      <h2>Supplier documents</h2>
      <p className="muted">Nothing is sent by this software: copy each request into your own mail. Documents are kept on this device only. A CAS number counts as verified only when you record it from a supplier document, with the date of that document.</p>
      <div className="cards">
        <div className="card">Materials in formula<b>{mats.length}</b></div>
        <div className="card">Identity verified<b>{verified}</b></div>
        <div className="card">CAS unverified<b>{analysis.unverifiedMaterials.length}</b></div>
        <div className="card">Suppliers to write to<b>{requests.length}</b></div>
      </div>
      {notice && <div className="banner warn" role="status">{notice}</div>}

      <h3>1. Request emails, grouped by supplier</h3>
      <div className="row">
        <label className="f">Your name<input value={sender.name} onChange={(e) => update({ sender: { ...sender, name: e.target.value } })} /></label>
        <label className="f">Your company<input value={sender.company} onChange={(e) => update({ sender: { ...sender, company: e.target.value } })} /></label>
        <label className="f" style={{ flexDirection: 'row', gap: 6 }}><input type="checkbox" checked={includeRequested} onChange={(e) => setIncludeRequested(e.target.checked)} /> Include documents already requested (reminder)</label>
        <button className="btn" disabled={!requests.length} onClick={() => download(new Blob([requestsToCsv(requests)], { type: 'text/csv;charset=utf-8' }), `${project.name.replace(/[^\w-]+/g, '-')}-supplier-requests.csv`)}>Download CSV</button>
        <button className="btn sec" disabled={!requests.length} onClick={() => void copy(requests.map(requestToText).join('\n\n----------------------------------------\n\n'))}>Copy all</button>
      </div>
      {requests.length === 0 && <p>Nothing to request: every required document is requested or received.</p>}
      {requests.some((r) => r.supplier === '(supplier not set)') && <div className="banner warn">Some materials have no supplier. Set the supplier in the material library, then the request is grouped properly.</div>}
      {requests.map((r) => (
        <details key={r.supplier}>
          <summary><b>{r.supplier}</b> <span className="muted">· {r.items.length} material(s){r.email ? ` · ${r.email}` : ' · no email set'}</span></summary>
          <textarea readOnly aria-label={`Request for ${r.supplier}`} style={{ minHeight: 260 }} value={requestToText(r)} />
          <div className="row">
            <button className="btn" onClick={() => void copy(requestToText(r))}>Copy this email</button>
            <button className="btn sec" onClick={() => { update({ materials: markRequested(project.materials, [r], today()) }); setNotice(`Marked as requested on ${today()}: ${r.items.length} material(s) for ${r.supplier}.`); }}>Mark these documents as requested today</button>
          </div>
        </details>
      ))}

      <Tracker mats={mats} setMaterial={setMaterial} />
      <SdsForm mats={mats} setMaterial={setMaterial} />
    </>
  );
}

function Tracker({ mats, setMaterial }: { mats: MaterialRecord[]; setMaterial: (m: MaterialRecord) => void }) {
  const [openOnly, setOpenOnly] = useState(true);
  const [msg, setMsg] = useState('');
  const kindsFor = (m: MaterialRecord): DocKind[] => requiredDocs(m.type);
  const docOf = (m: MaterialRecord, k: DocKind) => m.documents.find((d) => d.kind === k);
  const rows = mats.flatMap((m) => kindsFor(m).map((k) => ({ m, k, d: docOf(m, k) }))).filter((r) => !openOnly || !['received', 'reviewed'].includes(r.d?.status ?? 'missing'));
  const setField = (m: MaterialRecord, k: DocKind, field: 'requestedOn' | 'receivedOn' | 'reviewedOn', v: string) =>
    setMaterial({ ...m, documents: m.documents.map((d) => { if (d.kind !== k) return d; const n = { ...d }; if (v) n[field] = v; else delete n[field]; return n; }) });
  const attach = async (m: MaterialRecord, k: DocKind, f: File) => {
    const key = `${m.id}:${k}`;
    if (!(await putAttachment(key, f))) { setMsg('This browser would not store the file. Keep the original and note its name.'); return; }
    const st = docOf(m, k)?.status ?? 'missing';
    const base = st === 'received' || st === 'reviewed' ? m : setDocStatus(m, k, 'received', today());
    setMaterial({ ...base, documents: base.documents.map((d) => (d.kind === k ? { ...d, fileRef: key, fileName: f.name } : d)) });
    setMsg(`Stored "${f.name}" on this device for ${m.name}. It is not included in the project export file.`);
  };
  const open = async (d: { fileRef?: string }) => {
    const a = d.fileRef ? await getAttachment(d.fileRef) : undefined;
    if (a) download(a.blob, a.name); else setMsg('The stored file was not found on this device.');
  };
  const remove = async (m: MaterialRecord, k: DocKind) => {
    const ref = docOf(m, k)?.fileRef;
    if (ref) await deleteAttachment(ref);
    setMaterial({ ...m, documents: m.documents.map((d) => { if (d.kind !== k) return d; const { fileRef: _r, fileName: _n, ...rest } = d; return rest; }) });
  };
  return (
    <>
      <h3>2. Tracker</h3>
      <p className="muted">Status per material and document: not requested, requested, received, reviewed. A date is set the first time a step is reached. Attachments stay in this browser on this device.</p>
      <label className="f" style={{ flexDirection: 'row', gap: 6 }}><input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Show open items only (not yet received)</label>
      {msg && <div className="banner warn" role="status">{msg}</div>}
      <table>
        <thead><tr><th>Material</th><th>Document</th><th>Status</th><th>Requested</th><th>Received</th><th>Reviewed</th><th>Attachment</th></tr></thead>
        <tbody>
          {rows.map(({ m, k, d }) => (
            <tr key={`${m.id}:${k}`}>
              <td>{m.name}<div className="muted">{m.supplier ?? 'no supplier'}</div></td>
              <td>{DOC_LABEL[k]}</td>
              <td>
                <select aria-label={`Status: ${m.name}, ${DOC_LABEL[k]}`} value={d?.status === 'not-applicable' ? 'missing' : d?.status ?? 'missing'} onChange={(e) => setMaterial(setDocStatus(m, k, e.target.value as DocStatus, today()))}>
                  {STATUSES.map((s) => <option key={s} value={s}>{DOC_STATUS_LABEL[s]}</option>)}
                </select>
              </td>
              {(['requestedOn', 'receivedOn', 'reviewedOn'] as const).map((f) => (
                <td key={f}><input type="date" aria-label={`${f}: ${m.name}, ${DOC_LABEL[k]}`} value={d?.[f] ?? ''} onChange={(e) => setField(m, k, f, e.target.value)} /></td>
              ))}
              <td>
                {d?.fileRef ? (
                  <>
                    <button className="btn sec" onClick={() => void open(d)}>{d.fileName ?? 'file'}</button>{' '}
                    <button className="btn sec" onClick={() => void remove(m, k)}>Remove</button>
                  </>
                ) : (
                  <input type="file" aria-label={`Attach file: ${m.name}, ${DOC_LABEL[k]}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) void attach(m, k, f); e.target.value = ''; }} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p>No open items.</p>}
    </>
  );
}

function SdsForm({ mats, setMaterial }: { mats: MaterialRecord[]; setMaterial: (m: MaterialRecord) => void }) {
  const [id, setId] = useState('');
  const m = mats.find((x) => x.id === id);
  const [f, setF] = useState({ document: '', date: '', cas: '', ec: '', comp: '', upper: false });
  const [errors, setErrors] = useState<string[]>([]);
  const [info, setInfo] = useState<string[]>([]);
  const pick = (mid: string) => {
    setId(mid); setErrors([]); setInfo([]);
    const x = mats.find((y) => y.id === mid);
    const v = x?.verification;
    setF({
      document: v?.document ?? '', date: v?.date ?? '', cas: v?.cas ?? x?.cas ?? '', ec: v?.ec?.[0] ?? x?.ec?.[0] ?? '',
      comp: v?.composition.map((r) => [r.name ?? '', r.cas, r.ec ?? '', r.min !== undefined && r.max !== undefined ? (r.min === r.max ? String(r.min) : `${r.min} - ${r.max}`) : r.max !== undefined ? `< ${r.max}` : ''].join('\t')).join('\n') ?? '', upper: false,
    });
  };
  const save = () => {
    if (!m) return;
    const parsed = m.type === 'single' ? { rows: [], rejected: [] } : parseSdsComposition(f.comp);
    const r = captureSds(m, { document: f.document, date: f.date, cas: f.cas, ec: f.ec, composition: parsed.rows }, today());
    const rej = parsed.rejected.map((x) => `Row not read (no valid CAS): ${x}`);
    if (r.errors.length) { setErrors([...r.errors, ...rej]); setInfo([]); return; }
    let next = r.material;
    const notes = [...r.warnings, ...rej];
    if (f.upper && m.type !== 'single') {
      const { constituents, skipped } = compositionToConstituents(parsed.rows);
      next = { ...next, constituents };
      notes.push(`Constituents set to the upper bound of each range (flagged "estimated").${skipped.length ? ` No upper bound for ${skipped.join(', ')}: skipped.` : ''}`);
    }
    setMaterial(next);
    setErrors([]);
    setInfo([`Verified from "${f.document}" dated ${f.date}.`, ...notes]);
  };
  return (
    <>
      <h3>3. Record identity from a safety data sheet (section 3)</h3>
      <p className="muted">Enter what the document says, not what you expect. Without a document name and its date nothing is verified. A CAS typed anywhere else stays UNVERIFIED (amber).</p>
      <label className="f">Material
        <select value={id} onChange={(e) => pick(e.target.value)}>
          <option value="">choose…</option>
          {mats.map((x) => <option key={x.id} value={x.id}>{x.name}{identityVerified(x) ? ' ✓' : ''}</option>)}
        </select>
      </label>
      {m && (
        <>
          <div>{identityVerified(m) ? <span className="tag ok">VERIFIED {m.verification!.date}</span> : <span className="tag warn">UNVERIFIED</span>} <span className="muted">{m.type}{m.cas ? ` · library CAS ${m.cas}` : ' · no CAS yet'}</span></div>
          <div className="row">
            <label className="f">Document (supplier, title, revision, section)<input value={f.document} onChange={(e) => setF({ ...f, document: e.target.value })} placeholder="Givaudan SDS rev. 4, section 3" /></label>
            <label className="f">Document date<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
            {m.type === 'single' && <label className="f">CAS number<input value={f.cas} onChange={(e) => setF({ ...f, cas: e.target.value })} /></label>}
            <label className="f">EC number<input value={f.ec} onChange={(e) => setF({ ...f, ec: e.target.value })} /></label>
          </div>
          {m.type !== 'single' && (
            <>
              <label className="f">Composition from section 3 (name, CAS, EC, range per row)
                <textarea style={{ minHeight: 110 }} value={f.comp} onChange={(e) => setF({ ...f, comp: e.target.value })} placeholder={'Citral\t5392-40-5\t226-394-6\t≥ 25 - < 50 %'} />
              </label>
              <label className="f" style={{ flexDirection: 'row', gap: 6 }}><input type="checkbox" checked={f.upper} onChange={(e) => setF({ ...f, upper: e.target.checked })} /> Also use the upper bound of each range as the constituent level (cautious; marked "estimated")</label>
            </>
          )}
          <button className="btn" onClick={save}>Record from this document</button>
          {errors.map((x, i) => <div key={i} className="banner fail" role="alert">{x}</div>)}
          {info.map((x, i) => <div key={i} className={i === 0 ? 'banner warn' : 'muted'} style={i === 0 ? { borderColor: 'var(--ok)', background: 'var(--ok-bg)' } : undefined}>{x}</div>)}
        </>
      )}
    </>
  );
}
