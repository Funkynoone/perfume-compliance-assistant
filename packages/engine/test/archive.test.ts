import { describe, expect, it } from 'vitest';
import { hasWork, identityKey, libraryWithArchive, linesUsing, newMaterial, parseFormula, sharingIdentity, syncLibrary } from '../src';

const lines = (t: string) => parseFormula(t).lines;
const single = (name: string, cas: string, extra = {}) => newMaterial(name, 'single', { cas, ...extra });

describe('syncLibrary without a dictionary (restoring and archiving only)', () => {
  const a = single('Linalool', '78-70-6', { supplier: 'Acme' });
  const b = single('Coumarin', '91-64-5');
  it('moves entries the formula does not use to the archive, whole', () => {
    const r = syncLibrary({ lines: lines('Linalool,1,1\nOther,1,9'), materials: [a, b], archive: [], create: false });
    expect(r.materials).toEqual([a]);
    expect(r.archive).toEqual([b]);
    expect(r.archived).toEqual(['Coumarin']);
  });
  it('restores an archived entry by name or alias, untouched, and never creates without a dictionary', () => {
    const withAlias = { ...b, aliases: ['Cumarin (old name)'] };
    const r = syncLibrary({ lines: lines('Linalool,1,1\nCumarin (old name),1,1\nUnknown thing,1,1'), materials: [a], archive: [withAlias], create: true });
    expect(r.materials.map((m) => m.name)).toEqual(['Linalool', 'Coumarin']);
    expect(r.materials[1]).toBe(withAlias);
    expect(r.archive).toEqual([]);
    expect(r.restored).toEqual(['Cumarin (old name)']);
    expect(r.created).toEqual([]);
  });
  it('an empty formula archives everything and loses nothing', () => {
    const r = syncLibrary({ lines: [], materials: [a, b], archive: [], create: true });
    expect(r.materials).toEqual([]);
    expect(r.archive).toHaveLength(2);
  });
  it('an entry in the archive with the same id as one that is archived now is replaced by the newer one, not duplicated', () => {
    const old = single('Coumarin', '91-64-5');
    const newer = { ...old, supplier: 'Beta' };
    const r = syncLibrary({ lines: lines('Linalool,1,1'), materials: [a, newer], archive: [old], create: false });
    expect(r.archive).toHaveLength(1);
    expect(r.archive[0].supplier).toBe('Beta');
  });
  it('a shared CAS alone never merges or restores: same-CAS entries stay separate, with or without work', () => {
    const d1 = single('Hedione HC', '24851-98-7');
    const d2 = single('Hedione (Firmenich)', '24851-98-7');
    const l = lines('Hedione HC,1,1\nHedione (Firmenich),1,1');
    const r = syncLibrary({ lines: l, materials: [d1, d2], archive: [], create: false });
    expect(r.materials).toEqual([d1, d2]);
    expect(r.materials.every((m) => m.aliases.length === 0)).toBe(true);
    expect(sharingIdentity(d1, r.materials)!.others).toEqual([d2]);
    expect(sharingIdentity(d1, r.materials)!.label).toBe('CAS 24851-98-7');
    // an archived entry with the CAS of a new line is not restored by it
    const arch = single('Hedione old name', '24851-98-7', { supplier: 'Acme' });
    const r2 = syncLibrary({ lines: lines('Hedione HC,1,1'), materials: [d1], archive: [arch], create: true });
    expect(r2.restored).toEqual([]);
    expect(r2.archive).toEqual([arch]);
    // a natural or a name-only entry has no sharing note
    expect(sharingIdentity(newMaterial('Vetiver oil', 'natural'), [newMaterial('Vetiver oil', 'natural')])).toBeNull();
  });
  it('an alias match is refused when the line names a different supplier than the entry has', () => {
    const arch = { ...single('Hedione HC', '24851-98-7', { supplier: 'Firmenich' }), aliases: ['Hedione (Givaudan)'] };
    const bad = syncLibrary({ lines: lines('Hedione (Givaudan),1,1'), materials: [], archive: [arch], create: false });
    expect(bad.restored).toEqual([]);
    expect(bad.archive).toEqual([arch]);
    const fine = syncLibrary({ lines: lines('Hedione HC,1,1'), materials: [], archive: [arch], create: false });
    expect(fine.restored).toEqual(['Hedione HC']);
    const okAlias = { ...arch, aliases: ['Hedione (Firmenich)'] };
    expect(syncLibrary({ lines: lines('Hedione (Firmenich),1,1'), materials: [], archive: [okAlias], create: false }).restored).toEqual(['Hedione (Firmenich)']);
  });
});

describe('helpers', () => {
  it('identity key: CAS for singles, name otherwise; work detection ignores what the dictionary fills in', () => {
    expect(identityKey(single('Linalool', '78-70-6'))).toBe('cas:78-70-6');
    expect(identityKey(newMaterial('Vetiver oil', 'natural'))).toBe('name:vetiver oil');
    expect(hasWork(single('Linalool', '78-70-6'))).toBe(false);
    expect(hasWork(single('Linalool', '78-70-6', { supplier: 'Acme' }))).toBe(true);
    expect(hasWork({ ...single('Linalool', '78-70-6'), identity: { status: 'confirmed' } })).toBe(true);
    expect(hasWork({ ...single('Linalool', '78-70-6'), identity: { status: 'auto-matched' }, notes: 'from the dictionary', aliases: ['x'] })).toBe(false);
  });
  it('lines using an entry, and library plus archive without double entries', () => {
    const m = { ...single('Hedione HC', '24851-98-7'), aliases: ['Hedione'] };
    expect(linesUsing(m, lines('Hedione HC,1,1\nHedione,1,1\nOther,1,1')).sort()).toEqual(['Hedione', 'Hedione HC']);
    expect(libraryWithArchive([m], [m, single('Coumarin', '91-64-5')]).map((x) => x.name)).toEqual(['Hedione HC', 'Coumarin']);
  });
});
