import type { Packs, Project } from './analysis';

/** FNV-1a: enough to tell whether the project changed since the last save to a file. */
export function quickHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${h.toString(16).padStart(8, '0')}-${s.length}`;
}

export const projectHash = (p: Project) => quickHash(JSON.stringify(p));

const pad = (n: number) => String(n).padStart(2, '0');
export const stamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
const safeName = (s: string) => s.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'fragrance';

export function exportFileName(p: Project, now = new Date()): string {
  return `${safeName(p.name)}-v${p.currentVersion || 1}-${stamp(now)}.pcproject.json`;
}

export interface BuildInfo { buildDate: string }

/** The project file: the project plus a small header that says which app and data packs wrote it. */
export function buildExport(p: Project, packs: Packs, build: BuildInfo, now = new Date()): string {
  return JSON.stringify({
    format: 'perfume-compliance-project',
    version: 1,
    exportedAt: now.toISOString(),
    app: { buildDate: build.buildDate },
    dataPacks: { ifra: packs.ifra.version, allergens: packs.allergens.version, euAnnexes: packs.annexes.consolidationDate, substances: packs.substances.version },
    project: p,
  }, null, 1);
}

export const packSummary = (packs: Packs, build: BuildInfo) =>
  `built ${build.buildDate} · IFRA ${packs.ifra.version} (sha ${packs.ifra.sourceSha256.slice(0, 8)}) · allergens ${packs.allergens.version} · EU Annexes consolidated ${packs.annexes.consolidationDate} · substance dictionary ${packs.substances.sha256.slice(0, 8)}`;

/* ---------- File System Access API (Chrome and Edge) ---------- */

export interface FsWritable { write(data: string): Promise<void>; close(): Promise<void> }
export interface FsFile { getFile(): Promise<{ text(): Promise<string> }>; createWritable(): Promise<FsWritable> }
export interface FsDir {
  name: string;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FsFile>;
  queryPermission?(d: { mode: 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?(d: { mode: 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
}

export const folderSaveSupported = (): boolean => typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

export const LATEST_FILE = 'PerfumeCompliance-latest.pcproject.json';
export const dailyBackupName = (now = new Date()) => `PerfumeCompliance-backup-${stamp(now).slice(0, 8)}.pcproject.json`;

export async function folderPermission(h: FsDir, ask: boolean): Promise<'granted' | 'denied' | 'prompt'> {
  if (!h.queryPermission) return 'granted';
  const q = await h.queryPermission({ mode: 'readwrite' });
  if (q === 'granted' || !ask) return q;
  return h.requestPermission ? h.requestPermission({ mode: 'readwrite' }) : q;
}

async function writeFile(h: FsDir, name: string, text: string) {
  const f = await h.getFileHandle(name, { create: true });
  const w = await f.createWritable();
  await w.write(text);
  await w.close();
}

/** Writes the latest copy and one dated backup per day into the chosen folder. */
export async function saveToFolder(h: FsDir, text: string, now = new Date()): Promise<string[]> {
  await writeFile(h, LATEST_FILE, text);
  const backup = dailyBackupName(now);
  await writeFile(h, backup, text);
  return [LATEST_FILE, backup];
}

export async function readLatestFromFolder(h: FsDir): Promise<string> {
  const f = await h.getFileHandle(LATEST_FILE);
  return (await f.getFile()).text();
}
