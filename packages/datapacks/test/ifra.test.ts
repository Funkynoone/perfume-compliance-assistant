import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCat4, parseIfraOverview, parseKinds } from '../src/ifra.ts';

describe('cell parsers', () => {
  it('combined types', () => expect(parseKinds('PROHIBITION_RESTRICTION_SPECIFICATION')).toEqual(['Prohibition', 'Restriction', 'Specification']));
  it('numbers and decimal commas', () => {
    expect(parseCat4(1.5).limit).toBeCloseTo(0.015);
    expect(parseCat4('0,40').limit).toBeCloseTo(0.004);
    expect(parseCat4('0.60').limit).toBeCloseTo(0.006);
  });
  it('annotated cells go to review, never to a guessed number', () => {
    expect(parseCat4('See Notebox ')).toMatchObject({ review: expect.any(String) });
    expect(parseCat4('0.0015 (5-MOP)').limit).toBeUndefined();
    expect(parseCat4(null)).toEqual({});
  });
});

const xlsx = fileURLToPath(new URL('../../../data-raw/ifra/overview.xlsx', import.meta.url));
const have = existsSync(xlsx);
describe.skipIf(!have)('IFRA 51 overview import (needs data-raw/ifra/overview.xlsx)', async () => {
  const std = have ? await parseIfraOverview(xlsx) : [];
  const get = (n: string) => std.find((s) => s.id === `IFRA_STD_${n}`)!;
  it('263 standards', () => expect(std.length).toBe(263));
  it('reproduces the ten Category 4 values of plan 4.1', () => {
    const exp: Record<string, number> = { '048': 0.11, '023': 1.5, '037': 4.7, '021': 0.6, '042': 6.5, '059': 2.6, '028': 3.8, '068': 20, '077': 0.043, '063': 30 };
    for (const [k, v] of Object.entries(exp)) expect(get(k).cat4Limit! * 100, k).toBeCloseTo(v, 9);
  });
  it('keeps full CAS lists', () => {
    expect(get('077').cas).toHaveLength(16);
    expect(get('063').cas).toHaveLength(7);
    expect(get('068').cas).toHaveLength(4);
    expect(get('048').cas).toEqual(['97-54-1', '5932-68-3']);
  });
  it('combined types kept; specification-only has no limit', () => {
    expect(get('063').kinds).toEqual(['Restriction', 'Specification']);
    expect(get('187').kinds).toEqual(['Specification']);
    expect(get('187').cat4Limit).toBeUndefined();
  });
  it('raspberry ketone resolves to IFRA_STD_217, 1 %', () => {
    expect(get('217').cas).toContain('5471-51-2');
    expect(get('217').cat4Limit).toBeCloseTo(0.01);
  });
  it('restrictions without a plain Category 4 number are flagged for review', () => {
    const bad = std.filter((s) => s.kinds.includes('Restriction') && s.cat4Limit === undefined && !s.review);
    expect(bad.map((s) => s.id)).toEqual([]);
  });
});
