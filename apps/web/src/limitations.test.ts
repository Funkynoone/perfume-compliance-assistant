import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIMITATIONS } from './limitations';

const rules = readFileSync(new URL('../../../docs/rules.md', import.meta.url), 'utf8');
const heads = rules.split(/\r?\n/).filter((l) => /^#{2,3} /.test(l)).map((l) => l.replace(/^#+ /, ''));

describe('known limitations page', () => {
  it('covers the things the app does not check', () => {
    const t = LIMITATIONS.flatMap((g) => g.items.map((i) => i.text)).join('\n');
    for (const x of ['never writes an assessment conclusion', 'CMR', 'REACH', 'Category 4', 'No points of departure ship', 'Stability, microbiological', 'every Dutch string is marked to be checked', '52nd Amendment', 'stays in this browser']) expect(t).toContain(x);
  });
  it('every referenced section exists in docs/rules.md', () => {
    for (const g of LIMITATIONS) for (const i of g.items) {
      if (!i.ref) continue;
      expect(heads.some((h) => h.startsWith(`${i.ref}.`) || h.startsWith(`${i.ref} `)), `section ${i.ref}`).toBe(true);
    }
  });
});
