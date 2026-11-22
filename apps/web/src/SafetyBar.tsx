import { useCallback, useEffect, useRef, useState } from 'react';
import type { Packs, Project } from './analysis';
import { BUILD_DATE } from './packsEmbedded';
import {
  buildExport, exportFileName, folderPermission, folderSaveSupported, projectHash, readLatestFromFolder, saveToFolder, type FsDir,
} from './safety';
import { getKv, importProject, setKv } from './store';

const SAVED_KEY = 'pc-saved-hash';
const REMIND_AFTER_MS = 5 * 60 * 1000;
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
const hhmm = (d: Date) => d.toTimeString().slice(0, 5);

function download(text: string, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

/**
 * Header controls for keeping the project safe: one-click export, import, an optional folder that is saved to
 * automatically (Chrome and Edge), and a reminder while there are changes that exist only in browser storage.
 */
export function SafetyBar({ project, packs, setProject, loaded }: { project: Project; packs: Packs | null; setProject: (p: Project) => void; loaded: boolean }) {
  const [savedHash, setSavedHash] = useState<string | null>(() => lsGet(SAVED_KEY));
  const [dirtySince, setDirtySince] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [notice, setNotice] = useState<string | null>(null);
  const [folder, setFolder] = useState<FsDir | null>(null);
  const [folderState, setFolderState] = useState<'none' | 'ok' | 'needs-click' | 'error'>('none');
  const [folderMsg, setFolderMsg] = useState('');
  const [backup, setBackup] = useState<{ at: string; project: Project } | null>(null);
  const hashRef = useRef('');
  const supported = folderSaveSupported();

  const hash = projectHash(project);
  hashRef.current = hash;
  const empty = !project.formulaText.trim() && project.materials.length === 0;
  const dirty = loaded && !empty && hash !== savedHash;
  const markSaved = useCallback((h: string) => { lsSet(SAVED_KEY, h); setSavedHash(h); setDirtySince(null); }, []);

  // when the project starts to differ from the last file copy, start the clock
  // starting a clock when the state flips is a legitimate effect: it reads the time, an external system
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (dirty && dirtySince === null) setDirtySince(Date.now()); }, [dirty, dirtySince]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  // the browser asks before closing the tab while changes exist only in browser storage
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  // remembered folder from an earlier session
  useEffect(() => {
    if (!supported) return;
    getKv<FsDir>('folder').then(async (h) => {
      if (!h) return;
      setFolder(h);
      try { setFolderState((await folderPermission(h, false)) === 'granted' ? 'ok' : 'needs-click'); } catch { setFolderState('needs-click'); }
    });
    getKv<{ at: string; project: Project }>('project-backup').then((b) => b && setBackup(b));
  }, [supported]);

  const doExport = () => {
    if (!packs) return;
    download(buildExport(project, packs, { buildDate: BUILD_DATE }), exportFileName(project));
    markSaved(hash);
    setNotice(`Exported ${exportFileName(project)}. Keep it somewhere safe, for example your Documents folder.`);
  };

  const writeFolder = useCallback(async (h: FsDir, p: Project, ask: boolean) => {
    if (!packs) return;
    try {
      if ((await folderPermission(h, ask)) !== 'granted') { setFolderState('needs-click'); setFolderMsg('Click "Allow folder access" to continue saving.'); return; }
      const names = await saveToFolder(h, buildExport(p, packs, { buildDate: BUILD_DATE }));
      markSaved(projectHash(p));
      setFolderState('ok');
      setFolderMsg(`Saved to folder "${h.name}" at ${hhmm(new Date())} (${names.join(', ')})`);
    } catch (e) {
      setFolderState('error');
      setFolderMsg(`Could not write to the folder: ${(e as Error).message}. Use "Export project" instead.`);
    }
  }, [packs, markSaved]);

  // automatic saving into the chosen folder, a few seconds after the last change
  useEffect(() => {
    if (!folder || folderState !== 'ok' || !dirty) return;
    const t = setTimeout(() => void writeFolder(folder, project, false), 4000);
    return () => clearTimeout(t);
  }, [folder, folderState, dirty, hash, project, writeFolder]);

  const chooseFolder = async () => {
    try {
      const h = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<FsDir> }).showDirectoryPicker({ id: 'perfume-compliance', mode: 'readwrite' });
      await setKv('folder', h);
      setFolder(h);
      await writeFolder(h, project, true);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') { setFolderState('error'); setFolderMsg(`Could not use that folder: ${(e as Error).message}. Create a new folder (for example Documents\\PerfumeCompliance) and choose that one; the browser refuses system folders such as Documents or Desktop themselves.`); }
    }
  };
  const restoreFromFolder = async () => {
    if (!folder) return;
    try {
      if ((await folderPermission(folder, true)) !== 'granted') { setFolderState('needs-click'); return; }
      const p = importProject(await readLatestFromFolder(folder));
      await takeBackup();
      setProject(p);
      markSaved(projectHash(p));
      setNotice(`Restored the project from the latest file in "${folder.name}".`);
    } catch (e) { setNotice(`Could not read ${folder.name}: ${(e as Error).message}`); }
  };

  async function takeBackup() {
    const b = { at: new Date().toISOString(), project };
    await setKv('project-backup', b);
    setBackup(b);
  }
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const p = importProject(await f.text());
      if (!empty) await takeBackup(); // the project that was open is kept, so an import can be undone
      setProject(p);
      markSaved(projectHash(p));
      setNotice(`Imported ${f.name}.${empty ? '' : ' The project that was open before is kept as a backup.'}`);
    } catch (e) { setNotice(`That file could not be imported: ${(e as Error).message}`); }
  };

  const minutes = dirtySince ? Math.round((now - dirtySince) / 60000) : 0;
  const escalate = dirty && dirtySince !== null && now - dirtySince >= REMIND_AFTER_MS;
  return (
    <>
      <span className="row" style={{ margin: 0 }}>
        <button className="btn sec" onClick={doExport} disabled={!packs}>Export project</button>
        <label className="btn sec" style={{ padding: '6px 14px', border: '1px solid var(--accent)', cursor: 'pointer', color: 'var(--accent)' }}>
          Import project
          <input type="file" accept=".json" hidden onChange={(e) => { void doImport(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {supported
          ? <button className="btn sec" onClick={chooseFolder} title="Choose a new folder you made, for example Documents\PerfumeCompliance. Chrome and Edge refuse Documents, Desktop or Downloads themselves.">{folder ? 'Change save folder' : 'Save to a folder automatically'}</button>
          : <span className="muted" title="Your browser cannot save to a folder by itself">Folder saving needs Chrome or Edge: use Export project</span>}
        <span role="status" className={`tag ${dirty ? 'warn' : 'ok'}`}>{empty ? 'Nothing to save yet' : dirty ? 'Changes not saved to a file' : 'Saved to a file'}</span>
      </span>
      <div style={{ flexBasis: '100%' }}>
        {escalate && <div className="banner fail" role="alert"><b>Back up your work.</b> The last {minutes} minute(s) of changes exist only in this browser. Browser storage can be cleared. <button className="btn" onClick={doExport}>Export now</button></div>}
        {folder && folderMsg && <div className={`banner ${folderState === 'ok' ? 'warn' : 'fail'}`} style={folderState === 'ok' ? { borderColor: 'var(--ok)', background: 'var(--ok-bg)' } : undefined}>
          {folderMsg}{folderState === 'needs-click' && <> <button className="btn" onClick={() => void writeFolder(folder, project, true)}>Allow folder access</button></>}
        </div>}
        {folder && !folderMsg && folderState === 'needs-click' && <div className="banner warn">Folder "{folder.name}" is remembered. <button className="btn" onClick={() => void writeFolder(folder, project, true)}>Allow folder access and save</button> <button className="btn sec" onClick={restoreFromFolder}>Restore the latest file from it</button></div>}
        {folder && folderState === 'ok' && <p className="muted" style={{ margin: '4px 0' }}>Automatic saving to "{folder.name}" is on. <button className="btn sec" onClick={restoreFromFolder}>Restore the latest file from it</button></p>}
        {notice && <div className="banner warn" role="status">{notice} <button className="btn sec" onClick={() => setNotice(null)}>Dismiss</button>{backup && notice.includes('backup') && <> <button className="btn" onClick={() => { setProject(backup.project); setNotice('The previous project is back.'); }}>Undo import</button></>}</div>}
        {!empty && backup && !notice && <p className="muted" style={{ margin: '4px 0' }}>A backup of the project that was open before the last import or restore exists ({backup.at.slice(0, 16).replace('T', ' ')}). <button className="btn sec" onClick={() => { setProject(backup.project); }}>Restore it</button></p>}
      </div>
    </>
  );
}
