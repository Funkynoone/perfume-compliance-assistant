import { describe, expect, it } from 'vitest';
import {
  TTC_CRITERIA, TTC_EXCLUSIONS, TTC_LIMITS, TTC_SOURCE, TTC_THRESHOLDS, mosTable, parseToxTable, toxProgress, validateTtc,
  type ExposureSettings, type RollupResult, type ToxEntry, type TtcEntry,
} from '../src';

const roll = (levels: Record<string, number>): RollupResult => ({
  byCas: new Map(Object.entries(levels).map(([c, level]) => [c, { level, contributors: [{ material: `m-${c}`, level }] }])),
  unidentified: [], assumedPure: [], incomplete: [], unverified: [],
});
// 1 g/day, retention 1, absorption 100 %, 60 kg: SED (mg/kg bw/d) = level x 1000 / 60
const x: ExposureSettings = { dailyAmountG: 1, retention: 1, absorption: 1, bodyWeightKg: 60, targetMos: 100, sources: { dailyAmountG: 't', retention: 't', absorption: 't', bodyWeightKg: 't', targetMos: 't' } };
const ttc = (cas: string, cramer: TtcEntry['cramer'], over: Partial<TtcEntry> = {}): TtcEntry => ({ cas, cramer, justification: 'structure reviewed', criteriaConfirmed: true, enteredOn: '2026-10-18', assessorConfirmed: true, ...over });
const pod = (cas: string, value: number): ToxEntry => ({ cas, podType: 'NOAEL', value, sourceDocument: 'test', enteredOn: '2026-10-18', assessorConfirmed: true });

describe('TTC thresholds are the SCCS Table 10 values, nothing else', () => {
  it('class I 46, class II treated as III at 2.3, class III 2.3, DNA-reactive 0.0025 ug/kg bw/day', () => {
    expect(TTC_THRESHOLDS.I.ugPerKgBwDay).toBe(46);
    expect(TTC_THRESHOLDS.II.ugPerKgBwDay).toBe(2.3);
    expect(TTC_THRESHOLDS.III.ugPerKgBwDay).toBe(2.3);
    expect(TTC_THRESHOLDS['DNA-reactive'].ugPerKgBwDay).toBe(0.0025);
    expect(TTC_THRESHOLDS.I.label).toMatch(/2760 ug\/person\/day/);
    expect(TTC_THRESHOLDS.III.label).toMatch(/138 ug\/person\/day/);
  });
  it('the source, criteria, exclusions and limits carry their page citations', () => {
    expect(TTC_SOURCE).toMatch(/Table 10 on p\.92/);
    expect(TTC_CRITERIA).toHaveLength(5);
    expect(TTC_EXCLUSIONS).toEqual(expect.arrayContaining(['inorganic chemicals', 'nanomaterials', 'steroids']));
    expect(TTC_LIMITS.join(' ')).toMatch(/not acceptable as a standalone|not acceptable on its own/i);
    expect(TTC_LIMITS.join(' ')).toMatch(/inhalation/);
  });
});

describe('TTC needs the assessor: class, justification and the criteria, no default', () => {
  it('rejects a missing class, justification or confirmation', () => {
    expect(validateTtc({})).toHaveLength(3);
    expect(validateTtc({ cramer: 'I', justification: ' ', criteriaConfirmed: true })).toHaveLength(1);
    expect(validateTtc({ cramer: 'I', justification: 'x', criteriaConfirmed: false })).toHaveLength(1);
    expect(validateTtc({ cramer: 'III', justification: 'x', criteriaConfirmed: true })).toEqual([]);
  });
  it('an invalid TTC entry is ignored: the substance stays "needs data"', () => {
    const r = mosTable(roll({ '78-70-6': 0.0001 }), [], x, [ttc('78-70-6', 'I', { justification: '' })]);
    expect(r[0].status).toBe('needs-data');
  });
});

describe('TTC in the margin of safety table', () => {
  // level 0.00001 -> SED 0.000167 mg/kg bw/d = 0.1667 ug/kg bw/d
  it('below the class I threshold is "ttc-below", never "pass"', () => {
    const [r] = mosTable(roll({ '78-70-6': 0.00001 }), [], x, [ttc('78-70-6', 'I')]);
    expect(r.status).toBe('ttc-below');
    expect(r.status).not.toBe('pass');
    expect(r.ttcRatio).toBeCloseTo(0.1667 / 46, 4);
  });
  it('the same exposure against class III (2.3) is still below; a larger exposure is "ttc-above"', () => {
    expect(mosTable(roll({ '78-70-6': 0.00001 }), [], x, [ttc('78-70-6', 'III')])[0].status).toBe('ttc-below');
    const [hi] = mosTable(roll({ '78-70-6': 0.0005 }), [], x, [ttc('78-70-6', 'III')]); // 8.33 ug/kg bw/d
    expect(hi.status).toBe('ttc-above');
    expect(hi.ttcRatio).toBeCloseTo(8.333 / 2.3, 3);
  });
  it('DNA-reactive uses 0.0025 ug/kg bw/day', () => {
    const [r] = mosTable(roll({ '78-70-6': 0.00001 }), [], x, [ttc('78-70-6', 'DNA-reactive')]);
    expect(r.status).toBe('ttc-above');
  });
  it('an unconfirmed TTC choice is provisional; a PoD takes precedence over TTC', () => {
    expect(mosTable(roll({ '78-70-6': 0.00001 }), [], x, [ttc('78-70-6', 'I', { assessorConfirmed: false })])[0].provisional).toBe(true);
    const [r] = mosTable(roll({ '78-70-6': 0.00001 }), [pod('78-70-6', 50)], x, [ttc('78-70-6', 'I')]);
    expect(r.status).toBe('pass');
    expect(r.ttcRatio).toBeUndefined();
  });
  it('without exposure settings nothing is computed, TTC or not', () => {
    const [r] = mosTable(roll({ '78-70-6': 0.00001 }), [], { ...x, dailyAmountG: undefined }, [ttc('78-70-6', 'I')]);
    expect(r.status).toBe('needs-exposure');
  });
});

describe('bulk paste of points of departure', () => {
  const known = ['78-70-6', '97-54-1', '24851-98-7'];
  it('reads a table the assessor prepared, unconfirmed, with her citations', () => {
    const t = 'CAS\ttype\tvalue\tunit\tspecies\troute\tsource\tpage\n78-70-6\tNOAEL\t117\tmg/kg bw/day\tRat\toral\tRIFM 2008\t4\n24851-98-7\tloael\t50,5\tmg/kg/day\tRat\toral\tSCCS 1234\t';
    const r = parseToxTable(t, known, '2026-10-18');
    expect(r.errors).toEqual([]);
    expect(r.entries).toHaveLength(2);
    expect(r.entries[0]).toMatchObject({ cas: '78-70-6', podType: 'NOAEL', value: 117, species: 'Rat', sourceDocument: 'RIFM 2008', page: '4', assessorConfirmed: false });
    expect(r.entries[1]).toMatchObject({ podType: 'LOAEL', value: 50.5 });
  });
  it('reports bad rows instead of guessing: invalid CAS, wrong unit, no source, bad type', () => {
    const t = '78-70-7,NOAEL,10,mg/kg bw/day,Rat,oral,src,1\n97-54-1,NOAEL,10,mg/kg,Rat,oral,src,1\n97-54-1,NOAEL,10,mg/kg bw/day,Rat,oral,,1\n97-54-1,NOEL,10,mg/kg bw/day,Rat,oral,src,1';
    const r = parseToxTable(t, known);
    expect(r.entries).toEqual([]);
    expect(r.errors).toHaveLength(4);
    expect(r.errors[0]).toMatch(/not a valid CAS/);
    expect(r.errors[1]).toMatch(/Unit must be mg\/kg bw\/day/);
    expect(r.errors[2]).toMatch(/Source document is required/);
    expect(r.errors[3]).toMatch(/type/);
  });
  it('substances that are not in the formula are listed as ignored, not stored', () => {
    const r = parseToxTable('50-00-0,NOAEL,10,mg/kg bw/day,Rat,oral,src,1', known);
    expect(r.entries).toEqual([]);
    expect(r.ignoredCas).toEqual(['50-00-0']);
  });
});

describe('status per substance', () => {
  it('not started, read, value entered, assessor confirmed', () => {
    const cas = '78-70-6';
    expect(toxProgress(cas, [], [], {})).toBe('not-started');
    expect(toxProgress(cas, [], [], { [cas]: '2026-10-18' })).toBe('read');
    expect(toxProgress(cas, [{ ...pod(cas, 5), assessorConfirmed: false }], [], {})).toBe('value-entered');
    expect(toxProgress(cas, [], [ttc(cas, 'I', { assessorConfirmed: false })], {})).toBe('value-entered');
    expect(toxProgress(cas, [pod(cas, 5)], [], {})).toBe('confirmed');
    expect(toxProgress(cas, [], [ttc(cas, 'I')], {})).toBe('confirmed');
  });
});
