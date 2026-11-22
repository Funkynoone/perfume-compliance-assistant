import { useEffect, useState } from 'react';
import type { Analysis, Packs, Project } from './analysis';
import type { DocModel } from './report';
import { versionLabel } from './versionBasics';
import { buildAll } from './reports';
import { download, printAsPdf, toDocxBlob, toHtml } from './writers';
import { inputHash } from './report';
import { ensureVersion, recordIssued } from './versions';
import { DEFAULT_TEMPLATE, MAX_LOGO_CHARS, loadTemplate, parseTemplate, saveTemplate, templateToJson, type DocTemplate } from './docTemplate';

export function DocsTab({ project, analysis, packs, update }: { project: Project; analysis: Analysis; packs: Packs; update: (p: Partial<Project>) => void }) {
  const [docs, setDocs] = useState<DocModel[]>([]);
  const [preview, setPreview] = useState<DocModel | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [tpl, setTpl] = useState<DocTemplate>(() => loadTemplate());
  const [tplMsg, setTplMsg] = useState<string[]>([]);
  const applyTpl = (t: DocTemplate, msgs: string[] = []) => { setTpl(t); setTplMsg([...msgs, ...(saveTemplate(t) ? [] : ['The settings could not be stored in this browser; they apply until you close the page.'])]); };
  const loadTplFile = async (f: File) => { const r = parseTemplate(await f.text()); applyTpl(r.template, [...r.errors, ...r.warnings, ...(r.errors.length ? [] : ['Template loaded.'])]); };
  const loadLogo = (f: File) => {
    const rd = new FileReader();
    rd.onload = () => { const url = String(rd.result); if (url.length > MAX_LOGO_CHARS || !/^data:image\/(png|jpeg);base64,/.test(url)) setTplMsg(['The logo must be a PNG or JPEG under about 500 kB.']); else applyTpl({ ...tpl, logoDataUrl: url }, ['Logo set.']); };
    rd.readAsDataURL(f);
  };
  useEffect(() => { buildAll(analysis, project, packs).then(setDocs); }, [analysis, project, packs]);
  // reports are tied to a saved formula version: make sure version 1 exists before anything is issued
  useEffect(() => { if (!project.versions.length && analysis.lines.length) ensureVersion(project).then((p) => update({ versions: p.versions, currentVersion: p.currentVersion })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const issue = async (d: DocModel) => {
    const p = await ensureVersion(project);
    const next = recordIssued(p, d, await inputHash(p, packs));
    update({ versions: next.versions, currentVersion: next.currentVersion });
  };

  const open = async (d: DocModel) => {
    setBusy(d.id);
    try { download(await toDocxBlob(d, tpl), `${d.fileBase}.docx`); await issue(d); } finally { setBusy(null); }
  };
  if (analysis.lines.length === 0) return <p>Paste a formula first.</p>;
  return (
    <>
      <h2>Documents</h2>
      <p className="muted">Every document is a DRAFT for the safety assessor: the header says so, the footer lists the data pack versions and an input hash, and nothing is signed or concluded by the software. Word files are editable. For PDF, use "Print to PDF" and choose Save as PDF in the print dialog.</p>
      {!analysis.readiness.ready && <div className="banner warn" role="status">Not ready for assessor review: {analysis.readiness.blockers.length} material(s) have no verified identity ({analysis.readiness.blockers.slice(0, 6).map((x) => x.name).join(', ')}{analysis.readiness.blockers.length > 6 ? ', ...' : ''}). Documents made now are drafts and say so.</div>}
      {analysis.annex.some((r) => r.status === 'fail') && <div className="banner fail" role="alert">The documents will show a limit exceeded. Resolve it before sending them for review.</div>}
      <p className="muted">{versionLabel(project)}. Downloading, printing or saving a document records it as issued for this formula version; if the formula changes later it is shown as outdated.</p>
      <details>
        <summary><b>Document template</b> <span className="muted">· fonts, logo, header and footer text, contents list, page numbers</span></summary>
        <p className="muted">All documents use one template. Edit a copy of the settings file and load it here. The DRAFT mark, formula version, data pack versions and date cannot be switched off. Fonts must be installed on the computer that opens the file; otherwise Word substitutes one. The contents list in Word fills in after you right-click it and choose Update field (Word asks when the file opens).</p>
        <div className="row">
          <button className="btn sec" onClick={() => download(new Blob([templateToJson(tpl)], { type: 'application/json' }), 'doc-template.json')}>Download current settings</button>
          <label className="f">Load a settings file<input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadTplFile(f); e.target.value = ''; }} /></label>
          <label className="f">Logo (PNG or JPEG)<input type="file" accept="image/png,image/jpeg" onChange={(e) => { const f = e.target.files?.[0]; if (f) loadLogo(f); e.target.value = ''; }} /></label>
          {tpl.logoDataUrl && <button className="btn sec" onClick={() => applyTpl({ ...tpl, logoDataUrl: '' })}>Remove logo</button>}
          <button className="btn sec" onClick={() => applyTpl({ ...DEFAULT_TEMPLATE }, ['Default template restored.'])}>Restore default</button>
        </div>
        <div className="row">
          <label className="f">Header line<input value={tpl.headerText} maxLength={200} onChange={(e) => applyTpl({ ...tpl, headerText: e.target.value })} /></label>
          <label className="f">Footer line<input value={tpl.footerText} maxLength={200} onChange={(e) => applyTpl({ ...tpl, footerText: e.target.value })} /></label>
        </div>
        {tplMsg.map((m, i) => <div key={i} className="banner warn" role="status">{m}</div>)}
        <p className="muted">Now: {tpl.fontBody} / {tpl.fontHeading}, {tpl.bodySizePt} pt, {tpl.pageSize}, contents {tpl.showToc ? 'on' : 'off'}, page numbers {tpl.showPageNumbers ? 'on' : 'off'}{tpl.logoDataUrl ? ', logo set' : ''}.</p>
      </details>
      <table>
        <thead><tr><th>Document</th><th>Actions</th></tr></thead>
        <tbody>
          {docs.map((d) => (
            <tr key={d.id}>
              <td>{d.title}</td>
              <td className="row" style={{ margin: 0 }}>
                <button className="btn" disabled={busy === d.id} onClick={() => open(d)}>Download Word</button>
                <button className="btn sec" onClick={() => { printAsPdf(d, tpl); void issue(d); }}>Print to PDF</button>
                <button className="btn sec" onClick={() => setPreview(preview?.id === d.id ? null : d)}>{preview?.id === d.id ? 'Hide preview' : 'Preview'}</button>
                <button className="btn sec" onClick={() => { download(new Blob([toHtml(d, tpl)], { type: 'text/html' }), `${d.fileBase}.html`); void issue(d); }}>HTML</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {preview && <iframe title={`Preview of ${preview.title}`} srcDoc={toHtml(preview, tpl)} style={{ width: '100%', height: 640, border: '1px solid var(--line)', background: '#fff', marginTop: 12 }} />}
    </>
  );
}
