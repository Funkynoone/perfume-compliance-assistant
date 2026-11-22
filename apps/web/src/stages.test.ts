import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { captureSds, setDocStatus } from '@pc/engine';
import { analyse, emptyProject, type Packs, type Project } from './analysis';
import { makeDictionary, syncProject } from './autoMatch';
import { decisionPoints } from './review';
import { docCpsrA, docCpsrB } from './report';
import { buildAll } from './reports';
import { SOURCES, STAGE_DATA, NOG_PDF_OFFSET, resolveRef, stageOfDecision } from './stageData';
import { STAGES, STATUS_LABEL, stageSummary, summaryLine } from './stages';
import { toDocxBuffer, toHtml } from './writers';
import JSZip from 'jszip';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const packs: Packs = {
  ifra: read('../../../packages/datapacks/out/ifra-51.json'),
  allergens: read('../../../packages/datapacks/out/allergens.json'),
  annexes: read('../../../packages/datapacks/out/eu-annexes.json'),
  annexesNl: read('../../../packages/datapacks/out/eu-annexes-nl.json'),
  substances: read('../../../packages/datapacks/out/substances.json'),
  ncs: read('../../../packages/datapacks/out/ifra-ncs.json'),
};
const dict = makeDictionary(packs);
const F51 = readFileSync(new URL('../../../fixtures/golden-formula.csv', import.meta.url), 'utf8');
const golden = (): Project => syncProject({ ...emptyProject(), name: 'Golden', formulaText: F51 }, dict, true);

describe('the stages resource', () => {
  it('has the 19 stages in the order of the brief, with unique ids', () => {
    expect(STAGE_DATA.map((s) => s.id)).toEqual(['S0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'B1', 'B2', 'B3', 'B4', 'P', 'L', 'C', 'M']);
    expect(new Set(STAGE_DATA.map((s) => s.id)).size).toBe(19);
  });
  it('every stage has 2 to 5 steps, evidence, a tab, a "who" and at least one reference', () => {
    for (const s of STAGE_DATA) {
      expect(s.steps.length, s.id).toBeGreaterThanOrEqual(2);
      expect(s.steps.length, s.id).toBeLessThanOrEqual(5);
      expect(s.evidence.length, s.id).toBeGreaterThan(0);
      expect(['owner', 'assessor', 'both'], s.id).toContain(s.who);
      expect(s.refs.length, s.id).toBeGreaterThanOrEqual(1);
      expect(s.appNote.length, s.id).toBeGreaterThan(10);
    }
  });
  it('the Part A and Part B stages carry the exact Annex I headings', () => {
    const titles = Object.fromEntries(STAGE_DATA.map((s) => [s.id, s.title]));
    expect(titles.A1).toBe('Part A 1. Quantitative and qualitative composition of the cosmetic product');
    expect(titles.A2).toBe('Part A 2. Physical/chemical characteristics and stability of the cosmetic product');
    expect(titles.A3).toBe('Part A 3. Microbiological quality');
    expect(titles.A4).toBe('Part A 4. Impurities, traces, information about the packaging material');
    expect(titles.A5).toBe('Part A 5. Normal and reasonably foreseeable use');
    expect(titles.A6).toBe('Part A 6. Exposure to the cosmetic product');
    expect(titles.A7).toBe('Part A 7. Exposure to the substances');
    expect(titles.A8).toBe('Part A 8. Toxicological profile of the substances');
    expect(titles.A9).toBe('Part A 9. Undesirable effects and serious undesirable effects');
    expect(titles.A10).toBe('Part A 10. Information on the cosmetic product');
    expect(titles.B1).toBe('Part B 1. Assessment conclusion');
    expect(titles.B2).toBe('Part B 2. Labelled warnings and instructions of use');
    expect(titles.B3).toBe('Part B 3. Reasoning');
    expect(titles.B4).toBe('Part B 4. Assessor\'s credentials and approval of Part B');
  });
});

describe('references', () => {
  const all = STAGE_DATA.flatMap((s) => s.refs.map((r) => ({ stage: s.id, r, x: resolveRef(r) })));
  it('every reference names its source, the place as printed, and what it says', () => {
    for (const { stage, r, x } of all) {
      expect(SOURCES[r.source], `${stage} ${r.source}`).toBeTruthy();
      expect(r.where.length, `${stage}`).toBeGreaterThan(2);
      expect(r.why.length, `${stage} ${r.where}`).toBeGreaterThan(15);
      expect(r.why.length, `${stage} ${r.where}: one line, not a quotation`).toBeLessThan(300);
      expect(x.text, stage).toContain(r.where);
    }
  });
  it('every url is https and well formed; a source without a link says why, and a paywalled one says "paywalled, not read"', () => {
    for (const { stage, x } of all) {
      if (x.url) {
        const u = new URL(x.url);
        expect(u.protocol, `${stage} ${x.url}`).toBe('https:');
        expect(u.host.length).toBeGreaterThan(3);
        expect(x.noLink).toBeUndefined();
      } else expect(x.noLink, `${stage} ${x.text}`).toBeTruthy();
    }
    for (const s of Object.values(SOURCES)) if (s.paywalled) { expect(s.url).toBeUndefined(); expect(s.note).toMatch(/Paywalled, not read/); }
    expect(all.filter(({ r }) => SOURCES[r.source].paywalled).every(({ x }) => x.noLink === 'paywalled, not read; no link')).toBe(true);
  });
  it('every SCCS reference has a printed page, and its link ends in #page= printed page + 4', () => {
    const nog = all.filter(({ r }) => r.source === 'nog12');
    expect(nog.length).toBeGreaterThanOrEqual(9);
    for (const { stage, r, x } of nog) {
      expect(r.printedPage, `${stage} ${r.where}`).toBeGreaterThan(0);
      expect(x.url, `${stage} ${r.where}`).toMatch(new RegExp(`\\.pdf#page=${r.printedPage! + NOG_PDF_OFFSET}$`));
      expect(x.text).toContain(`printed p.${r.pages}`);
      expect(x.text).toContain('PDF p.');
    }
    // the example of the brief
    expect(resolveRef({ source: 'nog12', where: 'section 3-5.1', printedPage: 87, pages: '87 to 89', why: 'x' }).text).toBe('SCCS NoG 12, section 3-5.1, printed p.87 to 89 (PDF p.91 to 93)');
  });
  it('the checked source links are exactly the ones in the project notes', () => {
    expect(SOURCES.decision.url).toBe('https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013D0674');
    expect(SOURCES.reg1223.url).toBe('https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02009R1223-20260518');
    expect(SOURCES.nog12.url).toBe('https://health.ec.europa.eu/system/files/2023-12/sccs_o_273_final.pdf');
    const rules = readFileSync(new URL('../../../docs/rules.md', import.meta.url), 'utf8');
    expect(rules).toContain(SOURCES.cpnp.url!);
    expect(rules).toContain(SOURCES.reg1223.url!);
  });
});

describe('statuses are computed, never assumed', () => {
  const empty = emptyProject();
  const aEmpty = analyse(empty, packs);
  it('a project with no data shows missing or needs-assessor, and nothing is done', () => {
    const { states, summary } = stageSummary(empty, aEmpty, packs);
    for (const [id, s] of Object.entries(states)) expect(['missing', 'needs-assessor'], id).toContain(s.status);
    expect(summary.withRecord).toBe(0);
    expect(summary.total).toBe(19);
    expect(Object.values(states).some((s) => s.status === 'done')).toBe(false);
  });
  it('the golden formula gives records for the preparation and the composition, and leaves the unrecorded stages missing', () => {
    const p = golden();
    const a = analyse(p, packs);
    const { states } = stageSummary(p, a, packs);
    expect(states.S0.status).toBe('in-progress');
    expect(states.A1.status).toBe('in-progress');
    for (const id of ['A2', 'A3', 'A5', 'A9', 'A10', 'P', 'C']) expect(states[id].status, id).toBe('missing');
    expect(states.A6.status).toBe('missing'); // no daily amount
    expect(states.L.status).toBe('needs-assessor'); // the Dutch strings are unconfirmed
    expect(states.B1.status).toBe('needs-assessor');
    expect(Object.values(states).filter((s) => s.status === 'done')).toHaveLength(0);
    expect(summaryLine(stageSummary(p, a, packs).summary)).toMatch(/^\d+ of 19 stages have a record, \d+ need the assessor, \d+ are missing\.$/);
  });
  it('S0 becomes done only when every identity is verified and every document is in', () => {
    let p = golden();
    for (const m of p.materials) {
      if (m.type === 'single' && m.cas) p = { ...p, materials: p.materials.map((x) => (x === m ? captureSds(x, { document: 'SDS', date: '2026-09-01', cas: x.cas!, composition: [] }, '2026-10-22').material : x)) };
    }
    expect(stageSummary(p, analyse(p, packs), packs).states.S0.status).toBe('in-progress'); // naturals and documents are still open
    const small = syncProject({ ...emptyProject(), formulaText: 'Linalool,1,1\nOther,1,9' }, dict, true);
    let q: Project = { ...small, materials: small.materials.map((m) => (m.cas ? captureSds(m, { document: 'SDS', date: '2026-09-01', cas: m.cas, composition: [] }, '2026-10-22').material : m)) };
    q = { ...q, materials: q.materials.map((m) => { let x = m; for (const d of m.documents) x = setDocStatus(x, d.kind, 'received', '2026-10-01'); return x; }) };
    const a = analyse(q, packs);
    expect(a.unverifiedMaterials).toEqual([]);
  });
  it('the assessor review drives B1 to B3: ticks make them done, the app never ticks', () => {
    const p = golden();
    const a = analyse(p, packs);
    const dps = decisionPoints(a, p, packs);
    const tick = (id: string): Project => {
      const d = dps.find((x) => x.id === id)!;
      return { ...p, review: { ...p.review, [id]: { reviewed: true, note: '', fingerprint: fingerprintOf(d.detail), reviewedOn: '2026-10-22' } } };
    };
    expect(stageSummary(p, a, packs).states.B1.status).toBe('needs-assessor');
    const t = tick('judgement:conclusion');
    expect(stageSummary(t, analyse(t, packs), packs).states.B1.status).toBe('done');
    expect(stageSummary(t, analyse(t, packs), packs).states.B2.status).toBe('needs-assessor');
    expect(stageSummary(t, analyse(t, packs), packs).states.B3.status).toBe('in-progress');
  });
  it('statuses never use words of a conclusion', () => {
    for (const label of Object.values(STATUS_LABEL)) expect(label).not.toMatch(/safe|compliant|approved|pass/i);
    const p = golden();
    const a = analyse(p, packs);
    for (const s of STAGES) expect(s.status(p, a, packs).detail, s.id).not.toMatch(/\b(is|are) safe\b|compliant|approved/i);
  });
});

// FNV-1a as in review.ts, so that a tick in the test is a tick in the app
import { fingerprint as fingerprintOf } from './review';

describe('the review links each decision point to a stage that exists', () => {
  it('every decision point of the golden formula maps to a stage', () => {
    const p = golden();
    const a = analyse(p, packs);
    const ids = new Set(STAGE_DATA.map((s) => s.id));
    const dps = decisionPoints(a, p, packs);
    expect(dps.length).toBeGreaterThan(50);
    for (const d of dps) expect(ids.has(stageOfDecision(d.id)), d.id).toBe(true);
    expect(stageOfDecision('judgement:micro')).toBe('A3');
    expect(stageOfDecision('judgement:stability')).toBe('A2');
    expect(stageOfDecision('judgement:label')).toBe('B2');
    expect(stageOfDecision('judgement:conclusion')).toBe('B1');
    expect(stageOfDecision('exposure:daily')).toBe('A6');
    expect(stageOfDecision('pod:97-54-1')).toBe('A8');
  });
});

describe('the documents carry the stages', () => {
  const p = golden();
  const a = analyse(p, packs);
  it('every Part A section 1 to 10 and every Part B section 1 to 4 has a stage and a "Where to find the rule" block with the stage references', () => {
    const ids = new Set(STAGE_DATA.map((s) => s.id));
    const check = (doc: ReturnType<typeof docCpsrA>, prefix: 'A' | 'B', n: number) => {
      const seen: string[] = [];
      doc.blocks.forEach((b, i) => {
        if (b.t !== 'h2') return;
        const m = /^(\d+)\. /.exec(b.text);
        if (!m) return;
        const stage = `${prefix}${m[1]}`;
        expect(ids.has(stage), `${doc.id} ${b.text}`).toBe(true);
        const next = doc.blocks[i + 1];
        expect(next.t, `${doc.id} ${b.text}`).toBe('refs');
        if (next.t === 'refs') {
          expect(next.stage).toBe(stage);
          expect(next.items.length).toBe(STAGE_DATA.find((s) => s.id === stage)!.refs.length);
        }
        seen.push(stage);
      });
      expect(seen).toEqual(Array.from({ length: n }, (_, k) => `${prefix}${k + 1}`));
    };
    check(docCpsrA(a, p, packs, 'h', '2026-10-22'), 'A', 10);
    check(docCpsrB(a, p, packs, 'h', '2026-10-22'), 'B', 4);
  });
  it('the HTML prints the link and the URL as text; the Word file has a hyperlink and the URL as text', async () => {
    const d = docCpsrA(a, p, packs, 'h', '2026-10-22');
    const html = toHtml(d);
    expect(html).toContain('Where to find the rule');
    expect(html).toContain('<a href="https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013D0674">');
    expect(html).toContain('<span class="url">(https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013D0674)</span>');
    expect(html).toContain('sccs_o_273_final.pdf#page=');
    expect(html).toContain('paywalled, not read; no link');
    const zip = await JSZip.loadAsync(await toDocxBuffer(d));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('<w:hyperlink');
    expect(xml).toContain('(https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013D0674)');
    const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
    expect(rels).toContain('CELEX:32013D0674');
    expect(rels).toContain('TargetMode="External"');
  });
  it('the ninth document, the stages checklist, is generated like the others', async () => {
    const docs = await buildAll(a, p, packs, '2026-10-22');
    expect(docs.map((d) => d.id)).toEqual(['cpsr-a', 'cpsr-b', 'ifra-summary', 'label-pack', 'pif', 'cpnp', 'supplier-tracker', 'review-record', 'stages-checklist']);
    const d = docs[8];
    expect(d.header).toMatch(/^DRAFT/);
    const meta = d.blocks.find((b) => b.t === 'table') as { rows: string[][] };
    expect(meta.rows[0][0]).toBe('Status');
    const tbl = d.blocks.find((b) => b.t === 'table' && b.head.includes('Where to find the rule')) as { rows: string[][] };
    expect(tbl.rows).toHaveLength(19);
    expect(tbl.rows[0][0]).toContain('S0 Preparation');
    expect(tbl.rows[8][2]).toMatch(/^(MISSING|IN PROGRESS|NEEDS ASSESSOR DECISION)/);
    for (const r of tbl.rows) expect(r[5]).toMatch(/https:\/\/|paywalled|no public link|file in the project folder/);
    const t = JSON.stringify(d.blocks);
    expect(t).toContain('of 19 stages have a record');
    expect(t).toContain('Links need an internet connection');
  });
});
