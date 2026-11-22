import { describe, expect, it } from 'vitest';
import {
  SCCS_DEFAULTS, exposureProblems, migrateTox, mosTable, normaliseToxEntry, normaliseUnit, parseToxTable, podChain, validateToxEntry,
  type DermalAbsEntry, type ExposureSettings, type InhalationEntry, type RollupResult, type ToxEntry,
} from '../src';

const roll = (levels: Record<string, number>): RollupResult => ({
  byCas: new Map(Object.entries(levels).map(([c, level]) => [c, { level, contributors: [{ material: `m-${c}`, level }] }])),
  unidentified: [], assumedPure: [], incomplete: [], unverified: [],
});
// plan section 12 dummy exposure: 1 g/day, retention 1, absorption 100 %, 60 kg
const dummy: ExposureSettings = {
  dailyAmountG: 1, retention: 1, absorption: 1, bodyWeightKg: 60, targetMos: 100,
  sources: { dailyAmountG: 'test', retention: 'test', absorption: 'test', bodyWeightKg: 'test', targetMos: 'test' },
};
/** A fully described new-style entry: oral, 90-day, 7 days a week, confirmed. */
const pod = (cas: string, value: number, extra: Partial<ToxEntry> = {}): ToxEntry => ({
  cas, podType: 'NOAEL', value, studyRoute: 'oral', routeConfirmed: true, studyDuration: '90-day', sourceDocument: 'test report', enteredOn: '2026-10-22', assessorConfirmed: true, ...extra,
});
// level 0.003 of the product at 1 g/day, 60 kg, absorption 100 %, retention 1 gives SED = 0.003 x 1 x 1000 / 60 = 0.05 mg/kg bw/d
const SED05 = roll({ '78-70-6': 0.003 });
const mos = (e: ToxEntry, x: ExposureSettings = dummy) => mosTable(SED05, [e], x)[0];

describe('margin of safety: the chain from PoD to PoDsys (NoG 3-5.1.1.4, 3-5.1.2, 3-5.1.3, pp.87 to 89)', () => {
  it('matches the independent calculation from the plan: SED 0.3353, PoDsys needed 33.53, MoS 149.1 for an oral PoD of 100', () => {
    const [r] = mosTable(roll({ '24851-98-7': 0.020121 }), [pod('24851-98-7', 100)], dummy);
    expect(r.sed).toBeCloseTo(0.3353, 4);
    expect(r.chain!.step.podSys).toBe(50);
    expect(r.mos).toBeCloseTo(149.1, 1);
    expect(r.podNeeded).toBeCloseTo(33.53, 2);
    expect(r.status).toBe('pass');
    expect(r.provisional).toBe(false);
  });
  it('oral NOAEL 10 mg/kg bw/d with SED 0.05 gives MoS 100, not 200: the default oral absorption of 50 % halves the PoD', () => {
    const r = mos(pod('78-70-6', 10));
    expect(r.sed).toBeCloseTo(0.05, 12);
    expect(r.chain!.step).toMatchObject({ kind: 'oral-default', fraction: 0.5, podSys: 5 });
    expect(r.mos).toBeCloseTo(100, 9);
    expect(r.status).toBe('pass');
    expect(r.chain!.step.citation).toMatch(/3-5\.1\.2, p\.89/);
  });
  it('a MoS below the target fails; the same PoD read as already internal would have passed (the old, wrong result)', () => {
    const r = mos(pod('78-70-6', 8));
    expect(r.mos).toBeCloseTo(80, 9);
    expect(r.status).toBe('fail');
  });
  it('LOAEL: an additional factor of 3 by default', () => {
    const r = mos(pod('78-70-6', 10, { podType: 'LOAEL' }));
    expect(r.chain!.loael).toMatchObject({ applied: true, factor: 3 });
    expect(r.mos).toBeCloseTo(100 / 3, 9);
  });
  it('LOAEL: up to 10 case by case, only with a written justification', () => {
    const e = pod('78-70-6', 10, { podType: 'LOAEL', loaelFactor: 10 });
    expect(validateToxEntry(e)[0]).toMatch(/justification/);
    const ok = { ...e, factorJustification: 'wide dose spacing and a steep slope' };
    expect(validateToxEntry(ok)).toEqual([]);
    expect(mos(ok).mos).toBeCloseTo(10, 9);
    expect(mos(ok).chain!.loael.citation).toMatch(/justification: wide dose spacing/);
    expect(validateToxEntry({ ...ok, loaelFactor: 11 }).join()).toMatch(/up to 10/);
  });
  it('28-day study without a 90-day study: a factor of 3 for exposure duration; a BMDL is not corrected', () => {
    const r = mos(pod('78-70-6', 10, { studyDuration: '28-day' }));
    expect(r.chain!.duration).toMatchObject({ applied: true, factor: 3 });
    expect(r.mos).toBeCloseTo(100 / 3, 9);
    expect(mos(pod('78-70-6', 10, { podType: 'BMDL' })).chain!.loael.applied).toBe(false);
    expect(mos(pod('78-70-6', 10, { studyDuration: 'chronic' })).chain!.duration.applied).toBe(false);
  });
  it('dosing regimen: 5 days a week gives a correction of 5/7', () => {
    const r = mos(pod('78-70-6', 10, { dosingDaysPerWeek: 5 }));
    expect(r.chain!.dosing).toMatchObject({ days: 5, factor: 5 / 7 });
    expect(r.mos).toBeCloseTo((5 * 5) / 7 / 0.05, 9);
    expect(validateToxEntry(pod('78-70-6', 10, { dosingDaysPerWeek: 8 }))[0]).toMatch(/between 1 and 7/);
  });
  it('all factors together', () => {
    const r = mos(pod('78-70-6', 10, { podType: 'LOAEL', studyDuration: '28-day', dosingDaysPerWeek: 5 }));
    expect(r.chain!.podSysAdjusted).toBeCloseTo((10 * 0.5 * (5 / 7)) / 3 / 3, 12);
    expect(r.mos).toBeCloseTo(r.chain!.podSysAdjusted / 0.05, 12);
    expect(r.chain!.text).toMatch(/NOAEL|LOAEL 10 mg\/kg bw\/d \(oral, 28-day repeated dose\) x 0\.5 absorption = PoDsys 5 x dosing 5\/7 \/ LOAEL factor 3 \/ 28-day factor 3/);
  });
  it('measured oral absorption always wins over the default, and needs a basis and a source', () => {
    const e = pod('78-70-6', 10, { oralAbsorption: 0.8, oralAbsorptionBasis: 'measured', oralAbsorptionSource: 'ADME study X, table 3' });
    expect(validateToxEntry(e)).toEqual([]);
    const r = mos(e);
    expect(r.chain!.step).toMatchObject({ kind: 'oral-measured', fraction: 0.8, podSys: 8 });
    expect(r.mos).toBeCloseTo(160, 9);
    expect(validateToxEntry({ ...e, oralAbsorptionSource: '' }).join()).toMatch(/source/);
    expect(validateToxEntry({ ...e, oralAbsorptionBasis: undefined }).join()).toMatch(/basis/);
  });
  it('10 % oral absorption only on the basis of evidence of poor oral bioavailability', () => {
    const e = pod('78-70-6', 10, { oralAbsorption: 0.1, oralAbsorptionBasis: 'poor-bioavailability', oralAbsorptionSource: 'low bioavailability in the kinetics study' });
    expect(validateToxEntry(e)).toEqual([]);
    expect(mos(e).chain!.step).toMatchObject({ kind: 'oral-poor', podSys: 1 });
    expect(mos(e).mos).toBeCloseTo(20, 9);
    expect(validateToxEntry({ ...e, oralAbsorption: 0.2 }).join()).toMatch(/10 %/);
    expect(validateToxEntry({ ...e, oralAbsorptionSource: undefined }).join()).toMatch(/source/);
  });
});

describe('dermal and inhalation studies: the NoG is silent, so the app gives no number', () => {
  it('an inhalation PoD is NEEDS ASSESSOR DECISION with no MoS; the factor of 29 is named and not applied', () => {
    const r = mos(pod('78-70-6', 10, { studyRoute: 'inhalation' }));
    expect(r.status).toBe('needs-decision');
    expect(r.mos).toBeUndefined();
    expect(r.chain).toBeUndefined();
    expect(r.decisionReason).toMatch(/factor of 29/);
    expect(r.decisionReason).toMatch(/does not apply/);
  });
  it('a dermal PoD is NEEDS ASSESSOR DECISION with no MoS; no dermal absorption division is made', () => {
    const r = mos(pod('78-70-6', 10, { studyRoute: 'dermal' }));
    expect(r.status).toBe('needs-decision');
    expect(r.mos).toBeUndefined();
    expect(r.decisionReason).toMatch(/3-5\.1\.2, p\.88 to 89/);
    expect(r.decisionReason).toMatch(/p\.67/);
    expect(r.sed).toBeCloseTo(0.05, 12); // the SED is still shown
    expect(r.podNeeded).toBeCloseTo(5, 12);
  });
  it('the assessor can enter the internal dose directly, for any route, with a source and a justification; the result stays provisional until she confirms it', () => {
    const o = { value: 2, source: 'dermal NOAEL 20 mg/kg bw/d x 10 % absorption (dossier p.12)', justification: 'the in vitro absorption was 10 %', assessorConfirmed: false };
    for (const route of ['dermal', 'inhalation', 'oral'] as const) {
      const r = mos(pod('78-70-6', 20, { studyRoute: route, podSysOverride: o }));
      expect(r.status, route).toBe('fail'); // 2 / 0.05 = 40
      expect(r.mos, route).toBeCloseTo(40, 9);
      expect(r.chain!.step.kind).toBe('override');
      expect(r.chain!.step.citation).toContain('dossier p.12');
      expect(r.provisional, route).toBe(true);
      expect(r.provisionalReasons.join(), route).toMatch(/internal dose \(PoDsys\) entered by the assessor, not yet confirmed/);
    }
    const confirmed = mos(pod('78-70-6', 20, { studyRoute: 'dermal', podSysOverride: { ...o, assessorConfirmed: true } }));
    expect(confirmed.provisional).toBe(false);
    // the assessment factors still apply to an entered internal dose
    expect(mos(pod('78-70-6', 20, { studyRoute: 'dermal', podType: 'LOAEL', podSysOverride: { ...o, assessorConfirmed: true } })).mos).toBeCloseTo(40 / 3, 9);
  });
  it('an entered internal dose needs a value, a source and a justification', () => {
    const base = pod('78-70-6', 20, { studyRoute: 'dermal' });
    expect(validateToxEntry({ ...base, podSysOverride: { value: 2, source: '', justification: 'j', assessorConfirmed: false } }).join()).toMatch(/source/);
    expect(validateToxEntry({ ...base, podSysOverride: { value: 2, source: 's', justification: ' ', assessorConfirmed: false } }).join()).toMatch(/justification/);
    expect(validateToxEntry({ ...base, podSysOverride: { value: 0, source: 's', justification: 'j', assessorConfirmed: false } }).join()).toMatch(/greater than 0/);
    expect(validateToxEntry({ ...base, podSysOverride: { value: 2, source: 's', justification: 'j', assessorConfirmed: false } })).toEqual([]);
  });
});

describe('earlier entries without a study route', () => {
  const legacy: ToxEntry = { cas: '78-70-6', podType: 'NOAEL', value: 10, sourceDocument: 'old report', enteredOn: '2026-10-18', assessorConfirmed: true };
  it('load as oral, flagged "route not confirmed", and the MoS is provisional', () => {
    const n = normaliseToxEntry(legacy);
    expect(n).toMatchObject({ studyRoute: 'oral', routeConfirmed: false });
    const r = mos(legacy);
    expect(r.route).toBe('oral');
    expect(r.routeConfirmed).toBe(false);
    expect(r.provisional).toBe(true);
    expect(r.provisionalReasons.join()).toMatch(/route not confirmed/);
    expect(r.provisionalReasons.join()).toMatch(/study duration not recorded/);
    expect(r.mos).toBeCloseTo(100, 9); // read as oral: 10 x 0.5 / 0.05
  });
  it('an old free text that says dermal or inhalation is not read as oral: it loads as that route and gets no number', () => {
    expect(normaliseToxEntry({ ...legacy, route: 'dermal (rabbit)' })).toMatchObject({ studyRoute: 'dermal', routeConfirmed: false });
    expect(mos({ ...legacy, route: 'Inhalation' }).status).toBe('needs-decision');
    expect(normaliseToxEntry({ ...legacy, route: 'oral gavage' })).toMatchObject({ studyRoute: 'oral', routeConfirmed: false });
  });
  it('migrateTox writes the flags into the saved entries; an entry with a stated route stays confirmed', () => {
    const [a, b] = migrateTox([legacy, pod('106-24-1', 5)]);
    expect(a).toMatchObject({ studyRoute: 'oral', routeConfirmed: false });
    expect(b).toMatchObject({ studyRoute: 'oral', routeConfirmed: true });
    expect(migrateTox(undefined)).toEqual([]);
    expect(podChain(legacy).reasons.length).toBeGreaterThan(0);
  });
});

describe('margin of safety: unchanged behaviours', () => {
  it('fails when MoS is below target', () => {
    const [r] = mosTable(roll({ '24851-98-7': 0.020121 }), [pod('24851-98-7', 20)], dummy);
    expect(r.status).toBe('fail');
    expect(r.mos).toBeCloseTo(29.8, 1);
  });
  it('a missing PoD is never a pass', () => {
    const [r] = mosTable(roll({ '78-70-6': 0.004695 }), [], dummy);
    expect(r.status).toBe('needs-data');
    expect(r.podNeeded).toBeGreaterThan(0);
  });
  it('an unconfirmed PoD gives a provisional result', () => {
    const [r] = mosTable(roll({ '78-70-6': 0.004695 }), [pod('78-70-6', 1000, { assessorConfirmed: false })], dummy);
    expect(r.provisional).toBe(true);
    expect(r.provisionalReasons).toContain('PoD not confirmed by the assessor');
  });
  it('without a daily amount nothing is computed and nothing passes', () => {
    const x = { ...dummy, dailyAmountG: undefined };
    const [r] = mosTable(roll({ '78-70-6': 0.004695 }), [pod('78-70-6', 1000)], x);
    expect(r.status).toBe('needs-exposure');
    expect(r.sed).toBeUndefined();
  });
  it('uncited exposure inputs block results', () => {
    const x = { ...dummy, sources: { ...dummy.sources, bodyWeightKg: '' } };
    expect(exposureProblems(x).join()).toMatch(/bodyWeightKg has no source/);
    expect(mosTable(roll({ '78-70-6': 0.004695 }), [pod('78-70-6', 1000)], x)[0].status).toBe('needs-exposure');
  });
  it('SCCS defaults carry citations', () => {
    expect(SCCS_DEFAULTS.bodyWeightKg).toBe(60);
    expect(SCCS_DEFAULTS.absorption).toBe(0.5);
    for (const k of ['retention', 'absorption', 'bodyWeightKg', 'targetMos'] as const) expect(SCCS_DEFAULTS.sources[k]).toMatch(/SCCS/);
  });
});

describe('the SED: equation (4) from a dermal absorption assay, equation (5) percentage method, and the optional spray fraction', () => {
  const x4: ExposureSettings = { ...dummy, dermalStudy: { ssaCm2: 200, perDay: 1, ssaSource: 'NoG Table 4, p.29', perDaySource: 'NoG Table 4, p.29' } };
  const daa: DermalAbsEntry = { cas: '78-70-6', daaUgPerCm2: 10, source: 'in-use assay, report Y', enteredOn: '2026-10-22', assessorConfirmed: true };
  it('equation (4): SED = DAa x 10^-3 x SSA x fappl / bw', () => {
    const r = mosTable(SED05, [pod('78-70-6', 10)], x4, [], { dermalAbs: [daa] })[0];
    expect(r.sedMethod).toBe('dermal-absorption-study');
    expect(r.sed).toBeCloseTo((10 * 1e-3 * 200 * 1) / 60, 12);
    expect(r.mos).toBeCloseTo(5 / ((10 * 1e-3 * 200) / 60), 9);
  });
  it('without an assay the percentage method is used, with its 50 % default only there; an unconfirmed assay makes the result provisional', () => {
    const r = mosTable(SED05, [pod('78-70-6', 10)], x4)[0];
    expect(r.sedMethod).toBe('percentage');
    const p = mosTable(SED05, [pod('78-70-6', 10)], x4, [], { dermalAbs: [{ ...daa, assessorConfirmed: false }] })[0];
    expect(p.provisionalReasons.join()).toMatch(/dermal absorption \(ug\/cm2\) not confirmed/);
  });
  it('the dermal fraction of an ethanol-based spray (23.5 %, NoG Table 3A footnote 3, p.27) is off by default and multiplies the percentage SED only when chosen', () => {
    expect(mos(pod('78-70-6', 10)).sed).toBeCloseTo(0.05, 12);
    const x = { ...dummy, sprayFraction: { value: 0.235, source: 'NoG Table 3A, footnote 3, p.27 (Steiling et al., 2012)' } };
    expect(mos(pod('78-70-6', 10), x).sed).toBeCloseTo(0.05 * 0.235, 12);
    expect(mosTable(SED05, [pod('78-70-6', 10)], { ...x, ...x4 }, [], { dermalAbs: [daa] })[0].sed).toBeCloseTo((10 * 1e-3 * 200) / 60, 12); // equation (4) is not multiplied
    expect(exposureProblems({ ...dummy, sprayFraction: { value: 0.235, source: '' } }).join()).toMatch(/no source/);
    expect(exposureProblems({ ...dummy, sprayFraction: { value: 2, source: 's' } }).join()).toMatch(/\(0, 1\]/);
  });
  it('the dermal absorption equation needs both inputs with a source', () => {
    expect(exposureProblems({ ...dummy, dermalStudy: { ssaCm2: 200, ssaSource: 's', perDaySource: '' } }).join()).toMatch(/Applications per day/);
    expect(exposureProblems({ ...dummy, dermalStudy: { ssaCm2: 200, perDay: 1, ssaSource: '', perDaySource: 's' } }).join()).toMatch(/Skin surface area has no source/);
    expect(exposureProblems(x4)).toEqual([]);
  });
  it('an inhalation SED recorded by the assessor is attached to the row and used in no margin of safety', () => {
    const inh: InhalationEntry = { cas: '78-70-6', sedInhMgPerKgBwDay: 0.01, source: 'own two-box calculation, report Z', enteredOn: '2026-10-22' };
    const base = mosTable(SED05, [pod('78-70-6', 10)], dummy)[0];
    const r = mosTable(SED05, [pod('78-70-6', 10)], dummy, [], { inhalation: [inh] })[0];
    expect(r.sedInh).toEqual(inh);
    expect(r.mos).toBe(base.mos);
    expect(r.sed).toBe(base.sed);
  });
});

describe('tox entry guard', () => {
  it('rejects other units, missing source, missing route and bad values', () => {
    expect(normaliseUnit('mg/kg bw/d')).toBe('mg/kg bw/day');
    expect(normaliseUnit('mg/kg')).toBeNull();
    const base = { podType: 'NOAEL' as const, value: 10, sourceDocument: 'x', studyRoute: 'oral' as const, studyDuration: '90-day' as const };
    expect(validateToxEntry(base, 'mg/kg')[0]).toMatch(/Unit/);
    expect(validateToxEntry({ ...base, sourceDocument: undefined })).toHaveLength(1);
    expect(validateToxEntry({ ...base, value: -1 })).toHaveLength(1);
    expect(validateToxEntry(base)).toEqual([]);
    expect(validateToxEntry({ ...base, studyRoute: undefined })[0]).toMatch(/Route of the study/);
    expect(validateToxEntry({ ...base, studyDuration: undefined })[0]).toMatch(/Duration of the study/);
    expect(validateToxEntry({ ...base, studyDuration: undefined }, 'mg/kg bw/day', { requireDuration: false })).toEqual([]);
  });
  it('the bulk table reads the route and the optional duration and days; a route that is none of the three is refused', () => {
    const t = [
      '78-70-6\tNOAEL\t117\tmg/kg bw/day\tRat\toral\tRIFM 2008\t4\t90-day\t5',
      '78-70-6\tNOAEL\t30\tmg/kg bw/day\tRat\tdermal (patch)\tReport B\t2',
      '78-70-6\tNOAEL\t30\tmg/kg bw/day\tRat\tintraperitoneal\tReport C\t2',
      '78-70-6\tNOAEL\t30\tmg/kg bw/day\tRat\toral\tReport D\t2\tsix weeks',
    ].join('\n');
    const r = parseToxTable(t, ['78-70-6'], '2026-10-22');
    expect(r.entries).toHaveLength(2);
    expect(r.entries[0]).toMatchObject({ studyRoute: 'oral', routeConfirmed: true, studyDuration: '90-day', dosingDaysPerWeek: 5, assessorConfirmed: false });
    expect(r.entries[1]).toMatchObject({ studyRoute: 'dermal', studyDuration: undefined });
    expect(r.errors.join('\n')).toMatch(/Route of the study/);
    expect(r.errors.join('\n')).toMatch(/Study duration must be/);
  });
});
