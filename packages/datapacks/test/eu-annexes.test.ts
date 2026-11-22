import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkCounts, parseAnnex, rawReferenceScan } from '../src/eu-annexes.ts';

const header = '<tr><td><p>Reference number</p></td><td><p>Substance identification</p></td></tr><tr><td><p>Chemical name/INN</p></td></tr><tr><td><p>a</p></td><td><p>b</p></td><td><p>c</p></td><td><p>d</p></td><td><p>e</p></td><td><p>f</p></td><td><p>g</p></td><td><p>h</p></td><td><p>i</p></td></tr>';
const p = (t: string) => `<p class="oj-tbl-txt">${t}</p>`;
const td = (t: string, attrs = '') => `<td ${attrs}>${t === '' ? '' : p(t)}</td>`;
const table = (rows: string) => `<table><tbody>${header}${rows}</tbody></table>`;

describe('parser on synthetic markup', () => {
  // entry 1 has rowspan 3 on its first cell but only two rows; entry 2 must not inherit the leftovers
  const html = table(
    `<tr>${td('1', 'rowspan="3"')}${td('Alpha', 'rowspan="3"')}${td('Alpha INCI', 'rowspan="3"')}${td('50-00-0')}${td('200-001-8')}${td('(a) Oral products')}${td('(a) 1 %')}${td('')}${td('')}</tr>` +
    `<tr>${td('51-00-0')}${td('200-002-5')}${td('')}${td('')}${td('')}${td('')}</tr>` +
    `<tr>${td('2.')}${td('Beta')}${td('Beta INCI')}${td('64-17-5')}${td('200-578-6')}${td('Other products')}${td('0,5 %')}${td('')}${td('')}</tr>` +
    `<tr><td colspan="9"><p>▼M54</p></td></tr>` +
    `<tr>${td('►C14 3a ◄')}${td('Gamma')}${td('')}${td('67-56-1')}${td('')}${td('')}${td('')}${td('')}${td('')}</tr>`,
  );
  const parsed = parseAnnex('III', html, 'test');
  it('reads references with a trailing dot, markers and letters', () => {
    expect(parsed.entries.map((e) => e.ref)).toEqual(['1', '2', '3a']);
  });
  it('merges the sub-rows of an entry and keeps rowspan cells once', () => {
    const e = parsed.entries[0];
    expect(e.cas).toEqual(['50-00-0', '51-00-0']);
    expect(e.names).toEqual(['Alpha']);
    expect(e.inci).toEqual(['Alpha INCI']);
  });
  it('a rowspan that runs past its entry does not leak into the next entry', () => {
    const e = parsed.entries[1];
    expect(e.names).toEqual(['Beta']);
    expect(e.inci).toEqual(['Beta INCI']);
    expect(e.cas).toEqual(['64-17-5']);
    expect(e.maxConcentrations).toEqual(['0,5 %']);
    expect(e.productTypes).toEqual(['Other products']);
  });
  it('the independent scan agrees with the parse', () => {
    const c = checkCounts(parsed, html);
    expect(c).toMatchObject({ parsed: 3, raw: 3, highestParsed: 3, highestRaw: 3, ok: true });
    expect(rawReferenceScan(html).refs.sort()).toEqual(['1', '2', '3a']);
  });
  it('the build check fails and names the difference when an entry is lost', () => {
    const lost = { ...parsed, entries: parsed.entries.slice(0, 2) };
    const c = checkCounts(lost, html);
    expect(c.ok).toBe(false);
    expect(c.problems.join(' ')).toMatch(/parsed 2 entries but the independent scan finds 3 \(difference -1\); only in scan: 3a/);
  });
  it('the build check fails on a misaligned column', () => {
    const bad = { ...parsed, entries: parsed.entries.map((e, i) => (i === 0 ? { ...e, productTypes: ['64-17-5'] } : e)) };
    expect(checkCounts(bad, html).problems.join(' ')).toMatch(/column alignment/);
  });
});

const packPath = fileURLToPath(new URL('../out/eu-annexes.json', import.meta.url));
describe.skipIf(!existsSync(packPath))('eu-annexes pack (needs npm run data:build)', () => {
  const pack = JSON.parse(readFileSync(packPath, 'utf8'));
  const snap = JSON.parse(readFileSync(new URL('../../../fixtures/annex-iii-73-isoeugenol.json', import.meta.url), 'utf8'));

  it('has a manifest with source, date and hash, and every annex count was verified', () => {
    expect(pack.celex).toMatch(/^02009R1223-\d{8}$/);
    expect(pack.sourceUrl).toMatch(/publications\.europa\.eu\/resource\/celex\/02009R1223/);
    expect(pack.humanUrl).toMatch(/eur-lex\.europa\.eu/);
    expect(pack.consolidationDate).toBe('2026-05-18');
    expect(pack.retrieved).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(pack.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(pack.complete).toBe(true);
  });
  it('entry counts per annex', () => {
    const n = (a: string) => pack.records.filter((e: { annex: string }) => e.annex === a).length;
    expect({ II: n('II'), III: n('III'), IV: n('IV'), V: n('V'), VI: n('VI') }).toEqual({ II: 1762, III: 379, IV: 154, V: 58, VI: 35 });
    expect(pack.counts.III.highestReference).toBe(386);
  });
  it('REGRESSION: Annex III entry 73 (isoeugenol) is read exactly as printed', () => {
    const e = pack.records.find((x: { annex: string; ref: string }) => x.annex === 'III' && x.ref === '73');
    for (const k of Object.keys(snap.entry)) expect(e[k], k).toEqual(snap.entry[k]);
    expect(e.maxConcentrations).toEqual(['(b) 0,02 %']);
    expect(e.productTypes).toEqual(['(a) Oral products', '(b) Other products']);
    expect(e.cas).toEqual(['97-54-1', '5932-68-3', '5912-86-7']);
    expect(e.ec).toEqual(['202-590-7', '227-678-2', '227-633-7']);
  });
  it('no stray amendment markers or dash rows in any column', () => {
    const bad = pack.records.filter((e: Record<string, string[]>) => [...e.names, ...e.inci, ...e.other, ...e.wording, ...e.productTypes, ...e.maxConcentrations].some((x) => /^[▼►]|^[—]{3,}$/.test(x)));
    expect(bad).toEqual([]);
  });
  it('the trailing-dot references (345.) are not lost', () => {
    expect(pack.records.some((e: { annex: string; ref: string }) => e.annex === 'II' && e.ref === '345')).toBe(true);
  });
});
