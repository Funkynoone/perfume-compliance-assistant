import Dexie from 'dexie';
import { migrateTox, normaliseProduct } from '@pc/engine';
import { emptyProject, type Packs, type Project } from './analysis';
import { embeddedPacks } from './packsEmbedded';

class Db extends Dexie {
  kv!: Dexie.Table<{ key: string; value: unknown }, string>;
  constructor() {
    super('perfume-compliance');
    this.version(1).stores({ kv: 'key' });
  }
}
const db = new Db();

export async function getKv<T>(key: string): Promise<T | undefined> {
  try { return (await db.kv.get(key))?.value as T | undefined; } catch { return undefined; }
}
export async function setKv(key: string, value: unknown): Promise<void> {
  try { await db.kv.put({ key, value }); } catch { /* storage unavailable */ }
}

const MIRROR_KEY = 'pc-project-mirror';

/**
 * Written synchronously on every change, so an edit made a split second before the tab is closed is not lost
 * (IndexedDB writes are asynchronous and can be cut off by closing the page). The newest of the two copies is used on start.
 */
export function mirrorProject(p: Project): void {
  try { localStorage.setItem(MIRROR_KEY, JSON.stringify({ at: Date.now(), project: p })); } catch { /* storage full or unavailable: IndexedDB still holds the project */ }
}
function readMirror(): { at: number; project: Partial<Project> } | null {
  try { const t = localStorage.getItem(MIRROR_KEY); return t ? JSON.parse(t) : null; } catch { return null; }
}

export async function loadProject(): Promise<Project> {
  let row: { value?: unknown; at?: number } | undefined;
  try { row = await db.kv.get('project'); } catch { row = undefined; }
  const mirror = readMirror();
  const useMirror = mirror && (!row || (mirror.at ?? 0) > (row.at ?? 0));
  const chosen = (useMirror ? mirror!.project : row?.value) as Partial<Project> | undefined;
  const merged = { ...emptyProject(), ...chosen };
  return { ...merged, tox: migrateTox(merged.tox), product: normaliseProduct(merged.product) };
}

export async function saveProject(p: Project): Promise<void> {
  try {
    await db.kv.put({ key: 'project', value: p, at: Date.now() } as { key: string; value: unknown });
  } catch {
    /* storage unavailable: the app still works for this session */
  }
}

export async function loadPacks(): Promise<Packs> {
  return embeddedPacks;
}

export function exportProject(p: Project): string {
  return JSON.stringify({ format: 'perfume-compliance-project', version: 1, project: p }, null, 1);
}

export function importProject(text: string): Project {
  const j = JSON.parse(text);
  if (j?.format !== 'perfume-compliance-project' || !j.project) throw new Error('Not a project file');
  const merged = { ...emptyProject(), ...j.project };
  return { ...merged, tox: migrateTox(merged.tox), product: normaliseProduct(merged.product) };
}

// Attachments (supplier documents) live in their own table rows, not in the project, so the project stays small and exportable.
// They are not part of the project export file: keep the originals.
export async function putAttachment(key: string, file: File): Promise<boolean> {
  try { await db.kv.put({ key: `att:${key}`, value: { name: file.name, type: file.type, blob: file } }); return true; } catch { return false; }
}
export async function getAttachment(key: string): Promise<{ name: string; type: string; blob: Blob } | undefined> {
  try { return (await db.kv.get(`att:${key}`))?.value as { name: string; type: string; blob: Blob } | undefined; } catch { return undefined; }
}
export async function deleteAttachment(key: string): Promise<void> {
  try { await db.kv.delete(`att:${key}`); } catch { /* storage unavailable */ }
}
