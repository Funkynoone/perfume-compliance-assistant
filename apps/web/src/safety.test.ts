import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emptyProject, type Packs } from './analysis';
import {
  LATEST_FILE, buildExport, dailyBackupName, exportFileName, folderPermission, packSummary, projectHash, quickHash, readLatestFromFolder, saveToFolder, type FsDir,
} from './safety';
import { importProject } from './store';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
};

/** A directory handle in memory, shaped like the File System Access API. */
function fakeDir(opts: { permission?: 'granted' | 'prompt' | 'denied'; failWrite?: boolean } = {}) {
  const files = new Map<string, string>();
  const dir: FsDir & { files: Map<string, string>; asked: number } = {
    name: 'PerfumeCompliance', files, asked: 0,
    async getFileHandle(name, o) {
      if (!files.has(name) && !o?.create) throw new Error('NotFoundError');
      return {
        async getFile() { return { text: async () => files.get(name)! }; },
        async createWritable() {
          if (opts.failWrite) throw new Error('disk full');
          let buf = '';
          return { write: async (d: string) => { buf += d; }, close: async () => { files.set(name, buf); } };
        },
      };
    },
    async queryPermission() { return opts.permission ?? 'granted'; },
    async requestPermission() { dir.asked++; return opts.permission === 'denied' ? 'denied' : 'granted'; },
  };
  return dir;
}

describe('change detection and file names', () => {
  it('the project hash changes with any edit and not otherwise', () => {
    const p = emptyProject();
    expect(projectHash(p)).toBe(projectHash({ ...p }));
    expect(projectHash({ ...p, formulaText: 'a,1,1' })).not.toBe(projectHash(p));
    expect(quickHash('abc')).toBe(quickHash('abc'));
    expect(quickHash('abc')).not.toBe(quickHash('abd'));
  });
  it('export file names carry the fragrance, the version and the time, and are safe on Windows', () => {
    const p = { ...emptyProject(), name: 'Le Mâle: test/1', currentVersion: 3 };
    expect(exportFileName(p, new Date(2026, 9, 18, 14, 5))).toBe('Le-M-le-test-1-v3-20261018-1405.pcproject.json');
    expect(exportFileName(emptyProject(), new Date(2026, 0, 2, 3, 4))).toBe('Untitled-fragrance-v1-20260102-0304.pcproject.json');
    expect(dailyBackupName(new Date(2026, 9, 18, 14, 5))).toBe('PerfumeCompliance-backup-20261018.pcproject.json');
  });
});

describe('export and import round trip', () => {
  it('the exported file records the app build and the data pack versions and imports back unchanged', () => {
    const p = { ...emptyProject(), name: 'X', formulaText: 'Linalool,1,0.28', versions: [], currentVersion: 0 };
    const text = buildExport(p, packs, { buildDate: '2026-10-18' }, new Date('2026-10-18T12:00:00Z'));
    const j = JSON.parse(text);
    expect(j).toMatchObject({ format: 'perfume-compliance-project', exportedAt: '2026-10-18T12:00:00.000Z', app: { buildDate: '2026-10-18' } });
    expect(j.dataPacks).toMatchObject({ ifra: '51', euAnnexes: '2026-05-18' });
    expect(importProject(text)).toEqual({ ...emptyProject(), ...p });
  });
  it('a file that is not a project is refused with a message', () => {
    expect(() => importProject('{"hello":1}')).toThrow(/Not a project file/);
    expect(() => importProject('not json')).toThrow();
  });
  it('an older project file without versions or justifications still imports with defaults', () => {
    const old = JSON.stringify({ format: 'perfume-compliance-project', version: 1, project: { name: 'Old', formulaText: 'a,1,1' } });
    const p = importProject(old);
    expect(p.versions).toEqual([]);
    expect(p.annexJustifications).toEqual({});
    expect(p.name).toBe('Old');
  });
  it('the footer text lists the build date and every data pack version', () => {
    const t = packSummary(packs, { buildDate: '2026-10-18' });
    expect(t).toMatch(/built 2026-10-18/);
    expect(t).toMatch(/IFRA 51/);
    expect(t).toMatch(/allergens annex-III-2026-05-18/);
    expect(t).toMatch(/EU Annexes consolidated 2026-05-18/);
    expect(t).toMatch(/substance dictionary [0-9a-f]{8}/);
  });
});

describe('saving to a chosen folder (File System Access API, simulated)', () => {
  it('writes the latest file and one dated backup, and reads the latest back', async () => {
    const dir = fakeDir();
    const text = buildExport({ ...emptyProject(), formulaText: 'Linalool,1,0.28' }, packs, { buildDate: 'd' });
    const names = await saveToFolder(dir, text, new Date(2026, 9, 18, 9, 0));
    expect(names).toEqual([LATEST_FILE, 'PerfumeCompliance-backup-20261018.pcproject.json']);
    expect([...dir.files.keys()].sort()).toEqual([...names].sort());
    expect(await readLatestFromFolder(dir)).toBe(text);
    expect(importProject(await readLatestFromFolder(dir)).formulaText).toBe('Linalool,1,0.28');
  });
  it('a second save the same day overwrites that day\'s backup; a new day adds a new one', async () => {
    const dir = fakeDir();
    await saveToFolder(dir, 'v1', new Date(2026, 9, 18, 9, 0));
    await saveToFolder(dir, 'v2', new Date(2026, 9, 18, 17, 0));
    expect(dir.files.size).toBe(2);
    expect(dir.files.get(LATEST_FILE)).toBe('v2');
    await saveToFolder(dir, 'v3', new Date(2026, 9, 19, 8, 0));
    expect(dir.files.size).toBe(3);
  });
  it('permission: granted passes, prompt asks only when allowed to, denied stays denied', async () => {
    expect(await folderPermission(fakeDir({ permission: 'granted' }), false)).toBe('granted');
    const prompt = fakeDir({ permission: 'prompt' });
    expect(await folderPermission(prompt, false)).toBe('prompt');
    expect(prompt.asked).toBe(0);
    expect(await folderPermission(prompt, true)).toBe('granted');
    expect(prompt.asked).toBe(1);
    expect(await folderPermission(fakeDir({ permission: 'denied' }), true)).toBe('denied');
  });
  it('a failing disk raises an error the app can show, and reading a missing file fails clearly', async () => {
    await expect(saveToFolder(fakeDir({ failWrite: true }), 'x')).rejects.toThrow(/disk full/);
    await expect(readLatestFromFolder(fakeDir())).rejects.toThrow(/NotFound/);
  });
});
