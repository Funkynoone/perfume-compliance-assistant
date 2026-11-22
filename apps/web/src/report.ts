import type { PartASection } from '@pc/engine';
import { emptyProduct, hashableProduct, identityVerified, normaliseProduct } from '@pc/engine';
import { DOC_LABEL, materialStatus, type MaterialRecord } from '@pc/engine';
import type { Analysis, Packs, Project } from './analysis';
import { versionLabel } from './versionBasics';
import { OPEN_POINTS } from './openPoints';
import { resolveRef, stageById } from './stageData';
import { ingredientBlocks, labelWordingBlocks, nlBanner, precautionsTable } from './labelPack';
import { partASections, SECTION_TITLE } from './productStatus';
import { conclusionBlocks, credentialBlocks, productEvaluationBlocks, reassessmentBlocks, substanceEvaluationBlocks } from './partBBlocks';
import { carriedJustifications, conditionsTable, section1, section10, section2, section3, section4, section5, section8, section9, sectionStatusBlock } from './partABlocks';

export type Block =
  | { t: 'h1' | 'h2' | 'h3'; text: string }
  | { t: 'p'; text: string; tone?: 'muted' | 'warn' | 'fail' }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'fill'; label: string; hint?: string }
  | { t: 'check'; items: string[] }
  | { t: 'list'; items: string[]; numbered?: boolean }
  /** labelled empty fields to be filled by hand, for example the assessor identity */
  | { t: 'fields'; labels: string[] }
  /** table of contents: a field in Word, a linked list in HTML and PDF */
  | { t: 'toc' }
  /** "Where to find the rule": the references of a stage. The URL is printed as text too, so that it survives printing. */
  | { t: 'refs'; stage: string; items: { text: string; url?: string; note?: string }[] };

export interface DocModel {
  id: string;
  title: string;
  fileBase: string;
  header: string;
  footer: string;
  blocks: Block[];
}

export const DRAFT_HEADER = 'DRAFT, not valid until reviewed and signed by a qualified safety assessor';

/** The references of a stage as a block under its heading. */
export function refsBlock(stageId: string): Block {
  const st = stageById(stageId);
  if (!st) throw new Error(`no stage ${stageId}`);
  return { t: 'refs', stage: stageId, items: st.refs.map((r) => { const x = resolveRef(r); return { text: x.text, url: x.url, note: x.noLink }; }) };
}

export const pct = (x: number, d = 4) => `${(x * 100).toFixed(d)} %`;
const num = (x: number | undefined, d = 3) => (x === undefined ? 'not calculated' : x.toPrecision(d));
export const slug = (s: string) => s.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'fragrance';

/** Deterministic hash of everything that feeds a report (SHA-256, hex). */
export async function inputHash(project: Project, packs: Packs): Promise<string> {
  const { review: _r, assessorName: _a, snapshot: _s, versions: _v, currentVersion: _c, archive: _ar, product, ...rest } = project;
  // the undesirable effects log and the free notes never make issued reports outdated (they reach the assessor through a banner);
  // an untouched product record is left out so that projects without product data keep the hash they had
  const hp = JSON.stringify(hashableProduct(normaliseProduct(product)));
  const core = hp === JSON.stringify(hashableProduct(emptyProduct())) ? rest : { ...rest, product: JSON.parse(hp) };
  const payload = JSON.stringify({ project: core, packs: [packs.ifra.version, packs.ifra.sourceSha256, packs.allergens.version, packs.allergens.sourceSha256, packs.annexes.sourceSha256, packs.annexes.consolidationDate] });
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Version, packs, date and status table, then the unresolved items, the findings and the table of contents. First thing in every document. */
export function front(a: Analysis, p: Project, packs: Packs, hash: string, generated: string, title: string): Block[] {
  const items = unresolvedItems(a, p);
  return [
    { t: 'table', head: ['Item', 'Value'], rows: [
      ['Status', DRAFT_HEADER],
      ['Document', title],
      ['Fragrance', p.name],
      ['Formula version', versionLabel(p)],
      ['Generated', generated],
      ['IFRA data', `51st Amendment, pack ${packs.ifra.version} (sha ${packs.ifra.sourceSha256.slice(0, 8)})`],
      ['Allergen data', `Regulation (EU) 2023/1545 Annex III, pack ${packs.allergens.version} (sha ${packs.allergens.sourceSha256.slice(0, 8)})`],
      ['EU Annexes II to VI', `Regulation (EC) No 1223/2009 consolidated ${packs.annexes.consolidationDate} (sha ${packs.annexes.sourceSha256.slice(0, 8)})`],
      ['Input hash', hash.slice(0, 16)],
    ] },
    { t: 'h2', text: `Unresolved items (${items.length})` },
    { t: 'p', tone: 'muted', text: 'Everything below is open at the moment this document was generated. A result that rests on an open item is a minimum or provisional, whatever its status says.' },
    { t: 'list', items, numbered: true },
    ...(alerts(a).some((x) => x.t === 'p' && x.tone !== 'muted') ? [{ t: 'h2', text: 'Findings' } as Block] : []),
    ...alerts(a),
    { t: 'toc' },
  ];
}

export function footerText(packs: Packs, hash: string, generated: string, p?: Project): string {
  return `Data packs: IFRA ${packs.ifra.version} (sha ${packs.ifra.sourceSha256.slice(0, 8)}), allergens ${packs.allergens.version}, EU Annexes II-VI consolidated ${packs.annexes.consolidationDate} (sha ${packs.annexes.sourceSha256.slice(0, 8)}). Input hash ${hash.slice(0, 16)}. ${p ? `${versionLabel(p)}. ` : ''}Generated ${generated}.`;
}

/** CAS shown with its verification state: unverified numbers are marked wherever they appear in a document. */
export const casCell = (m: MaterialRecord): string => (m.cas ? `${m.cas}${identityVerified(m) ? ' (verified)' : ' (UNVERIFIED)'}` : 'MISSING');

/** Findings that every document shows up front: limits exceeded, prohibited substances, decisions waiting for the assessor. */
export function alerts(a: Analysis): Block[] {
  const out: Block[] = [];
  for (const f of a.annex.filter((x) => x.status === 'fail' && x.annex === 'III'))
    out.push({ t: 'p', tone: 'fail', text: `LIMIT EXCEEDED: ${f.names[0] ?? f.ref} is ${pct(f.level)} of the product against a cap of ${pct(f.cap!)} (Annex III entry ${f.ref}, Regulation (EC) No 1223/2009).` });
  for (const f of a.annex.filter((x) => x.status === 'fail' && x.annex === 'II'))
    out.push({ t: 'p', tone: 'fail', text: `PROHIBITED SUBSTANCE: ${f.names[0] ?? f.ref} is listed in Annex II entry ${f.ref} (${pct(f.level)} in the product).` });
  if (a.annex.some((x) => x.status === 'needs-decision'))
    out.push({ t: 'p', tone: 'warn', text: `ASSESSOR DECISION NEEDED: ${a.annex.filter((x) => x.status === 'needs-decision').map((x) => `${x.names[0] ?? x.ref} (Annex ${x.annex} ${x.ref})`).join(', ')}.` });
  if (a.annex.some((x) => x.status === 'not-expected-check'))
    out.push({ t: 'p', tone: 'warn', text: `NOT EXPECTED IN A PERFUME, CHECK: ${a.annex.filter((x) => x.status === 'not-expected-check').map((x) => `${x.names[0] ?? x.ref} (Annex ${x.annex} ${x.ref})`).join(', ')}.` });
  out.push({ t: 'p', tone: 'muted', text: `${a.annexInfo.text}.` });
  for (const r of a.ifra.filter((x) => x.status === 'fail' || x.status === 'present-prohibited'))
    out.push({ t: 'p', tone: 'fail', text: `IFRA: ${r.title} is ${pct(r.level)} against a Category 4 limit of ${r.limit !== undefined ? pct(r.limit) : 'none (prohibited)'}.` });
  return out;
}

const qual = (a: Analysis, status: string) => (status === 'pass' && a.allergensAreMinimums ? ' (identified part only: a minimum)' : '');
const names = (xs: string[], n = 6) => xs.slice(0, n).join(', ') + (xs.length > n ? `, and ${xs.length - n} more` : '');

/** Everything that is not settled, in one place, deduplicated. Shown at the top of every document. */
export function unresolvedItems(a: Analysis, p: Project): string[] {
  const out: string[] = [];
  if (a.notChecked.length) out.push(`NOT CHECKED: ${a.notChecked.length} formula line(s) have no identity or CAS and are excluded from every check (${names(a.notChecked)}). All totals are minimums.`);
  if (a.unverifiedMaterials.length) out.push(`CAS UNVERIFIED: ${a.unverifiedMaterials.length} material(s) were not read from a supplier document (${names(a.unverifiedMaterials)}). Results that use them rest on a CAS number the software holds, not on supplier evidence.`);
  if (a.unconfirmedMaterials.length) out.push(`PROVISIONAL IDENTITY: ${a.unconfirmedMaterials.length} material(s) were matched automatically from names and no person has confirmed them (${names(a.unconfirmedMaterials)}).`);
  if (a.compositionPending.length) out.push(`COMPOSITION NOT ACCEPTED: ${a.composition.filter((c) => c.state !== 'accepted').map((c) => `${c.name} (${c.state === 'none' ? 'no composition entered' : c.state === 'incomplete' ? `incomplete, ${(c.coverage.typical * 100).toFixed(0)} % of the weight listed` : 'not accepted'})`).slice(0, 6).join(', ')}${a.compositionPending.length > 6 ? `, and ${a.compositionPending.length - 6} more` : ''}. Restricted-substance and allergen results are minimums until every natural, mixture and base has an accepted composition.`);
  if (a.typicalLevels.length) out.push(`IFRA TYPICAL LEVELS USED (not supplier analysis): ${a.typicalLevels.join('; ')}. They cover only IFRA-restricted constituents.`);
  if (p.exposure.dailyAmountG === undefined) out.push('EXPOSURE NOT SET: the daily amount of use has no value, so no margin of safety is calculated.');
  const noPod = a.mos.filter((r) => !r.pod && !String(r.status).startsWith('ttc'));
  if (noPod.length) out.push(`NO POINT OF DEPARTURE: ${noPod.length} substance(s) have no point of departure and no TTC decision.`);
  if (!a.readiness.ready) out.push(`NOT READY FOR ASSESSOR REVIEW: ${a.readiness.blockers.length} material(s) have no verified identity and no recorded exception.`);
  for (const x of partASections(p, a).filter((y) => y.state === 'missing')) out.push(`PART A SECTION MISSING: ${SECTION_TITLE[x.id]}. ${x.detail} Provide it, or mark it not relevant with a justification that the assessor repeats in Part B.`);
  if (!p.currentVersion) out.push('FORMULA VERSION NOT SAVED: save a version before issuing documents.');
  if (!p.snapshot) out.push('NO FROZEN REVIEW SNAPSHOT: the assessor review has not been frozen.');
  return [...out, ...OPEN_POINTS];
}

const IFRA_STATUS: Record<string, string> = { pass: 'PASS', fail: 'FAIL', 'present-prohibited': 'PROHIBITED PRESENT', justified: 'JUSTIFIED BY ASSESSOR', 'checklist-only': 'SPECIFICATION: certificate needed', 'needs-review': 'READ THE STANDARD', absent: 'absent' };

/**
 * The status of an IFRA row as one label. An IFRA pass is never shown as a plain pass when the stricter EU Annex limit is exceeded:
 * it reads "IFRA PASS, EU FAIL", in the failure colour.
 */
export function ifraStatus(r: { status: string; euExceeded?: boolean }): { text: string; tone: 'ok' | 'warn' | 'fail' } {
  const base = IFRA_STATUS[r.status] ?? r.status;
  if (r.euExceeded) return { text: r.status === 'pass' || r.status === 'fail' ? `IFRA ${base}, EU FAIL` : `${base}, EU FAIL`, tone: 'fail' };
  return { text: base, tone: r.status === 'pass' ? 'ok' : r.status === 'fail' || r.status === 'present-prohibited' ? 'fail' : 'warn' };
}

const ifraTable = (a: Analysis): Block => ({
  t: 'table',
  head: ['Standard', 'Type', 'Level in product (worst case)', 'Typical level', 'Cat 4 limit', 'Utilisation', 'Status'],
  rows: a.ifra.map((r) => [
    `${r.id.replace('IFRA_STD_', '')} ${r.title}`,
    r.kinds.join(' + '),
    pct(r.level),
    pct(r.levelTypical),
    r.limit !== undefined ? pct(r.limit) : '-',
    r.utilisation !== undefined ? `${(r.utilisation * 100).toFixed(1)} %` : '-',
    ifraStatus(r).text + (r.euExceeded ? '' : qual(a, r.status)) +
      (r.specificationChecklist && r.status !== 'checklist-only' ? ' + specification: certificate needed' : '') + (r.provisional ? ' (provisional identity)' : '') + (r.unverified ? ' (CAS unverified)' : ''),
  ]),
});

const annexTable = (a: Analysis): Block => ({
  t: 'table',
  head: ['Annex entry', 'Substance', 'Level in product (worst case)', 'Typical level', 'Cap', 'Status', 'Match', 'Reason and wording'],
  rows: a.annex.filter((f) => f.status !== 'label-only').map((f) => [
    `Annex ${f.annex} entry ${f.ref}`,
    f.names[0] ?? '',
    pct(f.level),
    pct(f.levelTypical),
    f.cap !== undefined ? pct(f.cap) : '-',
    ({ fail: 'FAIL', pass: 'PASS', 'needs-decision': 'NEEDS ASSESSOR DECISION', justified: 'JUSTIFIED BY ASSESSOR', 'not-expected-check': 'NOT EXPECTED IN A PERFUME, CHECK', 'label-only': 'label only' } as Record<string, string>)[f.status] + qual(a, f.status) + (f.provisional ? ' (provisional identity)' : '') + (f.unverified ? ' (CAS unverified)' : ''),
    `${[...new Set(f.matchedCas.map((h) => h.via))].join('+')} ${Math.round(f.confidence * 100)} %`,
    [f.reason, ...(f.status === 'needs-decision' || f.status === 'fail' ? f.wording : [])].join(' '),
  ]),
});

const allergenTable = (a: Analysis): Block => ({
  t: 'table',
  head: ['Declare as (INCI)', 'Annex III entry', 'Typical level (label list)', 'Worst case (maximum)', 'Declare above 0.001 % (typical)', 'From'],
  rows: a.allergens.map((r) => [r.inci, String(r.entry), pct(r.level), pct(r.levelMax), (r.declare ? 'YES' : !r.declare && r.declareWorstCase ? 'no (YES at worst case)' : 'no') + (r.provisional ? ' (provisional identity)' : '') + (r.unverified ? ' (CAS unverified)' : ''), r.contributors.map((c) => `${c.material} ${pct(c.level)}`).join('; ')]),
});

const MOS_STATUS: Record<string, string> = { pass: 'PASS', fail: 'FAIL', 'needs-data': 'NEEDS DATA', 'needs-exposure': 'EXPOSURE NOT SET', 'needs-decision': 'NEEDS ASSESSOR DECISION (no margin of safety calculated)', 'ttc-below': 'BELOW TTC (screening only, not a pass)', 'ttc-above': 'ABOVE TTC' };

const mosTableBlock = (a: Analysis): Block[] => [
  {
    t: 'table',
    head: ['Substance (CAS)', 'Level in product (worst case)', 'SED mg/kg bw/d', 'Adjusted PoDsys needed for target MoS', 'PoD (type, route, source) and the steps to PoDsys', 'MoS', 'Status'],
    rows: a.mos.map((r) => [
      `${r.materials.join(' + ')} (${r.cas})`,
      pct(r.level),
      num(r.sed) + (r.sedMethod === 'dermal-absorption-study' ? ' (equation 4, dermal absorption study)' : ''),
      num(r.podNeeded),
      r.pod
        ? `${r.pod.podType} ${r.pod.value} mg/kg bw/d, ${r.route ?? 'oral'} route${r.routeConfirmed === false ? ' (route not confirmed)' : ''}; ${r.pod.sourceDocument}${r.pod.page ? `, p.${r.pod.page}` : ''}${r.pod.assessorConfirmed ? '' : ' [not confirmed]'}. ${r.chain ? r.chain.text : r.decisionReason ?? ''}`
        : 'none entered',
      r.mos === undefined ? '-' : num(r.mos, 4),
      MOS_STATUS[r.status] + qual(a, r.status) + (r.provisional ? ` (provisional: ${r.provisionalReasons.join('; ')})` : '') + (r.identityProvisional ? ' (provisional identity)' : '') + (r.identityUnverified ? ' (CAS unverified)' : ''),
    ]),
  },
  { t: 'p', tone: 'muted', text: 'Margin of safety = adjusted PoDsys / SED (NoG 3-5.1.3, p.89). An oral PoD is converted with the default 50 % oral absorption unless a measured value or evidence of poor bioavailability is recorded (NoG 3-5.1.2, p.89). A dermal or inhalation study gets no number from the software: the NoG does not say how to convert it, and the assessor either enters the internal dose with a justification or decides.' },
  {
    t: 'table',
    head: ['Substance (CAS)', 'Inhalation exposure (SEDinh)'],
    rows: a.mos.map((r) => [`${r.materials.join(' + ')} (${r.cas})`, r.sedInh ? `${num(r.sedInh.sedInhMgPerKgBwDay)} mg/kg bw/d, calculated by the assessor (${r.sedInh.source}). Not used in any margin of safety above.` : 'NOT ASSESSED. Inhalation exposure of a spray is not calculated by this software (NoG equations 6 to 9).']),
  },
];

function composition(a: Analysis, p: Project): Block[] {
  return [
    { t: 'p', text: `Concentrate share of the finished product: ${pct(p.concentrateShare, 2)} (${p.mode === 'as-weighed' ? 'whole concentrate as weighed, including dilution solvent' : 'pure material only, sensitivity mode'}). Concentrate as weighed ${a.totals.concentrateTotal.toFixed(3)} g; pure material ${a.totals.pureTotal.toFixed(3)} g.` },
    {
      t: 'table',
      head: ['Material', 'Dilution', 'Weight g', 'Pure g', 'Level in finished product', 'Library'],
      rows: a.totals.perLine.map((pl, i) => [a.lines[i].name, pct(a.lines[i].dilution, 1), a.lines[i].weight.toFixed(3), pl.pureG.toFixed(4), pct(pl.levelInProduct), a.unmatched.includes(a.lines[i]) ? 'no entry' : 'matched']),
    },
    { t: 'fill', label: 'Other ingredients of the finished product (denatured ethanol and its denaturant, water, antioxidant, colour, UV filter) with percentages', hint: 'Denaturant from the alcohol supplier safety data sheet.' },
    { t: 'fill', label: 'Solvent used for the dilutions in the formula' },
  ];
}

export function docCpsrA(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  const mats = a.formulaMaterials; // only the materials of the current formula
  const sec = new Map(partASections(p, a).map((x) => [x.id, x]));
  const S = (id: PartASection) => sectionStatusBlock(sec.get(id)!);
  return {
    id: 'cpsr-a', title: `CPSR Part A: cosmetic product safety information, ${p.name}`, fileBase: `${slug(p.name)}-CPSR-PartA-DRAFT`,
    header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p),
    blocks: [
      { t: 'h1', text: `Cosmetic Product Safety Report, Part A: ${p.name}` },
      { t: 'p', tone: 'muted', text: 'Prepared from the formula and material library with the software; every value cites its data pack. Sections marked FILL IN need evidence the software does not have. Regulation (EC) No 1223/2009 Annex I, Part A (section headings are the Annex wording).' },
      ...front(a, p, packs, hash, generated, `CPSR Part A, ${p.name}`),
      { t: 'h2', text: '1. Quantitative and qualitative composition of the cosmetic product' },
      refsBlock('A1'),
      ...S('A1'),
      ...composition(a, p),
      ...section1(a, p),
      { t: 'h3', text: 'Identity and documents per material' },
      { t: 'table', head: ['Material', 'Type', 'CAS / constituents', 'Missing documents'], rows: mats.map((m: MaterialRecord) => { const s = materialStatus(m); return [m.name, m.type, m.type === 'single' ? casCell(m) : m.constituents.length ? `${m.constituents.length} constituents${identityVerified(m) ? ' (verified)' : ' (UNVERIFIED)'}` : 'MISSING', s.missingDocs.map((d) => DOC_LABEL[d]).join('; ') || 'none']; }) },
      ...(a.composition.length ? [{ t: 'h3', text: 'Composition coverage of naturals, mixtures and bases' } as Block, { t: 'table', head: ['Material', 'Type', 'Constituents listed', 'Typical coverage', 'Maximum coverage', 'State'], rows: a.composition.map((c) => [c.name, c.type, String(c.coverage.listed), pct(c.coverage.typical, 1), pct(c.coverage.max, 1), c.state === 'accepted' ? 'ACCEPTED' : c.state === 'none' ? 'NO COMPOSITION' : c.state === 'incomplete' ? 'INCOMPLETE' : 'NOT ACCEPTED']) } as Block, { t: 'p', tone: 'muted', text: 'Limit checks use the maximum of each constituent range (worst case); the allergen label list uses the typical value. Rule to be confirmed by the assessor (rules.md section 14).' } as Block] : []),
      { t: 'h2', text: '2. Physical/chemical characteristics and stability of the cosmetic product' },
      refsBlock('A2'),
      ...S('A2'),
      ...section2(a, p),
      { t: 'h2', text: '3. Microbiological quality' },
      refsBlock('A3'),
      ...S('A3'),
      ...section3(p),
      { t: 'h2', text: '4. Impurities, traces, information about the packaging material' },
      refsBlock('A4'),
      ...S('A4'),
      ...section4(a, p),
      { t: 'h2', text: '5. Normal and reasonably foreseeable use' },
      refsBlock('A5'),
      ...S('A5'),
      ...section5(p),
      { t: 'h2', text: '6. Exposure to the cosmetic product' },
      refsBlock('A6'),
      ...S('A6'),
      conditionsTable(p),
      { t: 'table', head: ['Parameter', 'Value', 'Source'], rows: [
        ['Daily amount applied (g/day)', p.exposure.dailyAmountG === undefined ? 'NOT SET' : String(p.exposure.dailyAmountG), p.exposure.sources.dailyAmountG || 'none'],
        ['Retention factor', String(p.exposure.retention), p.exposure.sources.retention],
        ['Dermal absorption', pct(p.exposure.absorption, 0), p.exposure.sources.absorption],
        ['Body weight (kg)', String(p.exposure.bodyWeightKg), p.exposure.sources.bodyWeightKg],
        ['Target MoS', String(p.exposure.targetMos), p.exposure.sources.targetMos],
      ] },
      ...a.exposureIssues.map((m): Block => ({ t: 'p', tone: 'warn', text: m })),
      { t: 'h2', text: '7. Exposure to the substances' },
      refsBlock('A7'),
      ...S('A7'),
      { t: 'p', text: 'SED (mg/kg bw/day) = level in product x daily amount x 1000 x retention x absorption / body weight.' },
      ...mosTableBlock(a),
      { t: 'h2', text: '8. Toxicological profile of the substances' },
      refsBlock('A8'),
      ...S('A8'),
      { t: 'p', text: 'Points of departure are entered by the assessor from the original sources and shown in section 7 with their citation. Substances without an entry are listed as NEEDS DATA and have not been assessed.' },
      ...section8(a, p),
      { t: 'h2', text: '9. Undesirable effects and serious undesirable effects' },
      refsBlock('A9'),
      ...S('A9'),
      ...section9(p),
      { t: 'h2', text: '10. Information on the cosmetic product' },
      refsBlock('A10'),
      ...S('A10'),
      ...section10(p),
      { t: 'h2', text: 'Evidence checklist' },
      { t: 'check', items: ['Safety data sheets for all materials', 'IFRA certificates (state the Amendment)', 'Allergen declarations', 'Composition of natural and mixture materials', 'Stability results', 'Packaging supplier statements', 'Denatured ethanol safety data sheet and denaturant'] },
    ],
  };
}

export function docCpsrB(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  return {
    id: 'cpsr-b', title: `CPSR Part B skeleton: ${p.name}`, fileBase: `${slug(p.name)}-CPSR-PartB-DRAFT`,
    header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p),
    blocks: [
      { t: 'h1', text: `Cosmetic Product Safety Report, Part B: ${p.name}` },
      { t: 'p', tone: 'muted', text: 'Regulation (EC) No 1223/2009 Annex I, Part B. The software writes no conclusion. Sections 1 and 4 are for the safety assessor only.' },
      ...front(a, p, packs, hash, generated, `CPSR Part B, ${p.name}`),
      { t: 'h2', text: '1. Assessment conclusion' },
      refsBlock('B1'),
      ...conclusionBlocks(),
      { t: 'h2', text: '2. Labelled warnings and instructions of use' },
      refsBlock('B2'),
      { t: 'p', text: 'Suggested lines from the label module, in English and Dutch. The assessor accepts, changes or deletes each.' },
      nlBanner(),
      ...precautionsTable(a, packs),
      { t: 'h2', text: '3. Reasoning' },
      refsBlock('B3'),
      { t: 'h3', text: '3.1 Cosmetics Regulation, Annexes II to VI' },
      { t: 'p', tone: 'muted', text: `${a.annexInfo.text}. Label-only entries (no cap) are not listed; they appear in the allergen table.` },
      annexTable(a),
      { t: 'h3', text: '3.2 IFRA 51st Amendment, Category 4 (internal check, not an IFRA certificate)' },
      ifraTable(a),
      { t: 'h3', text: '3.3 Fragrance allergens (Regulation (EU) 2023/1545)' },
      allergenTable(a),
      { t: 'h3', text: '3.4 Margin of safety' },
      ...mosTableBlock(a),
      { t: 'h3', text: '3.5 Items of Part A marked not relevant or missing (the assessor repeats and validates each justification)' },
      ...carriedJustifications(a, p),
      { t: 'h3', text: '3.6 Safety evaluation of the substances and mixtures (Decision 4.3.1)' },
      ...substanceEvaluationBlocks(a),
      { t: 'h3', text: '3.7 Safety evaluation of the cosmetic product (Decision 4.3.2)' },
      ...productEvaluationBlocks(a, p),
      { t: 'h3', text: '3.8 When the assessment must be reviewed and updated (Decision 4.3.2)' },
      ...reassessmentBlocks(a, p, hash),
      { t: 'fill', label: 'Assessor reasoning: identity assumptions, constituent data, PoD choices, exposure settings, microbiological rationale' },
      { t: 'h2', text: '4. Assessor credentials and approval of Part B' },
      refsBlock('B4'),
      { t: 'p', tone: 'muted', text: 'Left empty on purpose. The software never fills these in.' },
      ...credentialBlocks(),
    ],
  };
}

export function docIfraSummary(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  return {
    id: 'ifra-summary', title: `IFRA compliance summary: ${p.name}`, fileBase: `${slug(p.name)}-IFRA-summary-DRAFT`,
    header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p),
    blocks: [
      { t: 'h1', text: `IFRA compliance summary: ${p.name}` },
      { t: 'p', tone: 'warn', text: 'Internal check, not an IFRA certificate. Category 4 (fine fragrance), 51st Amendment. Limits are weight/weight percent of the finished product.' },
      ...front(a, p, packs, hash, generated, 'IFRA compliance summary'),
      ifraTable(a),
      { t: 'p', tone: 'muted', text: 'Only standards whose substance is present in the identified part of the formula are listed. A substance with no standard is not shown as compliant. Natural complex substances count toward restricted substances: until their constituents are entered, those contributions are missing.' },
      { t: 'h2', text: 'Not checked' },
      { t: 'p', text: a.notChecked.length ? a.notChecked.join(', ') : 'none' },
    ],
  };
}

export function docLabelPack(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  return {
    id: 'label-pack', title: `Allergen and label pack: ${p.name}`, fileBase: `${slug(p.name)}-label-pack-DRAFT`,
    header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p),
    blocks: [
      { t: 'h1', text: `Allergen and label pack: ${p.name}` },
      ...front(a, p, packs, hash, generated, 'Allergen and label pack'),
      { t: 'h2', text: 'Fragrance allergens to declare (leave-on, above 0.001 %)' },
      ...(a.allergensAreMinimums ? [{ t: 'p', tone: 'warn', text: 'Levels are minimums: some materials are unidentified or have no accepted composition, so more allergens may need declaring.' } as Block] : []),
      allergenTable(a),
      ...(a.allergens.some((r) => !r.declare && r.declareWorstCase) ? [{ t: 'p', tone: 'warn', text: `Not on the label list at typical values, but above 0.001 % at the maximum of the supplier range: ${a.allergens.filter((r) => !r.declare && r.declareWorstCase).map((r) => r.inci).join(', ')}. The assessor decides whether to declare them.` } as Block] : []),
      { t: 'h2', text: 'Ingredient list draft (Article 19(1)(g)), INCI' },
      ...ingredientBlocks(a),
      ...labelWordingBlocks(a, packs),
      { t: 'h2', text: 'Allergen labelling dates (Regulation (EU) 2023/1545)' },
      { t: 'p', text: 'Declaration threshold: above 0.001 % in leave-on products (0.01 % in rinse-off). Footnoted entries of Annex III (new entries 328 to 371 and the entries marked in the Regulation): non-compliant products may be placed on the market until 31 July 2026 and made available on the market until 31 July 2028. Products on the market after those dates must comply. Entries 73 (isoeugenol) and 86 (citronellol) carry no transition footnote.' },
    ],
  };
}
