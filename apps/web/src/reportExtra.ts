import { DOC_LABEL, DOC_STATUS_LABEL, materialStatus, requiredDocs, type DocKind, type MaterialRecord } from '@pc/engine';
import type { Analysis, Packs, Project } from './analysis';
import { STAGES, STATUS_LABEL, stageSummary, summaryLine } from './stages';
import { resolveRef } from './stageData';
import { DRAFT_HEADER, casCell, front, footerText, pct, slug, type Block, type DocModel } from './report';

export function docPif(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  return {
    id: 'pif', title: `PIF index and templates: ${p.name}`, fileBase: `${slug(p.name)}-PIF-index-DRAFT`,
    header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p),
    blocks: [
      { t: 'h1', text: `Product Information File: index and templates, ${p.name}` },
      { t: 'p', tone: 'muted', text: 'Regulation (EC) No 1223/2009 Article 11. The Responsible Person keeps the file for 10 years after the last batch is placed on the market (11(1)). It is readily accessible, at the address on the label (Article 19(1)(a)), in electronic or other format, in a language easily understood by the competent authority (11(3)).' },
      ...front(a, p, packs, hash, generated, `PIF index and templates, ${p.name}`),
      { t: 'table', head: ['Part', 'Content', 'Status'], rows: [
        ['11(2)(a)', 'A description of the cosmetic product which enables the PIF to be clearly attributed to the product', 'Fill in below'],
        ['11(2)(b)', 'The cosmetic product safety report referred to in Article 10(1) (Annex I, Part A and Part B)', 'Part A and B drafts generated; Part B conclusion and signature by the assessor'],
        ['11(2)(c)', 'A description of the method of manufacturing and a statement on compliance with good manufacturing practice referred to in Article 8', 'Templates below'],
        ['11(2)(d)', 'Where justified by the nature or the effect of the cosmetic product, proof of the effect claimed', 'No claims by default'],
        ['11(2)(e)', 'Data on any animal testing performed by the manufacturer, his agents or suppliers, relating to the development or safety assessment of the product or its ingredients, including any animal testing performed to meet the legislative or regulatory requirements of third countries', 'Template below'],
      ] },
      { t: 'h2', text: '(a) Product description' },
      { t: 'p', text: `Name: ${p.name}. Fine fragrance, leave-on, skin application by spray (IFRA Category 4). Concentrate share ${pct(p.concentrateShare, 2)} of the finished product, base denatured ethanol.` },
      { t: 'fill', label: 'Pack sizes (ml), bottle, pump and cap, intended market' },
      { t: 'h2', text: '(c) Method of manufacture' },
      { t: 'fill', label: 'Manufacturing steps: weighing, dilution, blending, maceration, chilling and filtration, filling, labelling' },
      { t: 'fill', label: 'Premises, equipment cleaning and batch records' },
      { t: 'h3', text: 'GMP statement template' },
      { t: 'p', text: 'Statement on compliance with good manufacturing practice (Article 8 of Regulation 1223/2009; Article 11(2)(c)): the product is manufactured, controlled and stored in accordance with good manufacturing practice. Compliance is presumed where manufacture follows the relevant harmonised standard, EN ISO 22716 (reference published in the Official Journal; to be re-checked at the OJ). [Responsible Person to confirm this is true for the actual premises before signing. The Regulation does not prescribe the wording of the statement; the content of ISO 22716 is not verified here, the standard is paywalled.]' },
      { t: 'h2', text: '(d) Claims' },
      { t: 'p', text: 'No effect is claimed beyond fragrancing. Any claim added later needs proof here.' },
      { t: 'h2', text: '(e) Animal testing statement template' },
      { t: 'p', text: p.product.other.animalTesting ? `Data on animal testing (Article 11(2)(e)): ${p.product.other.animalTesting === 'none-known' ? 'none known, from supplier declarations' : `performed: ${p.product.other.animalDetails ?? ''}`}. Confirmed by the Responsible Person on ${p.product.other.animalConfirmedOn ?? '[date]'} (recorded in tab 4b). [Responsible Person to verify against supplier declarations before signing.]` : 'Data on animal testing (Article 11(2)(e)): [state any animal testing performed by the manufacturer, his agents or suppliers for the development or safety assessment of this product or its ingredients, including testing performed to meet requirements of third countries, or state that none is known from supplier declarations]. [Responsible Person to verify against supplier declarations before signing.]' },
      { t: 'h2', text: 'Retention and access' },
      { t: 'check', items: ['PIF location at the Responsible Person address', 'Retention 10 years after the last batch placed on the market (Article 11(1))', 'Updated when the formula, a supplier or a data pack changes'] },
    ],
  };
}

export function docCpnp(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  const levelOf = (m: MaterialRecord) =>
    a.totals.perLine.reduce((sum, pl, i) => ([m.name, ...m.aliases].includes(a.lines[i].name) ? sum + pl.levelInProduct : sum), 0);
  return {
    id: 'cpnp', title: `CPNP notification data sheet: ${p.name}`, fileBase: `${slug(p.name)}-CPNP-datasheet-DRAFT`,
    header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p),
    blocks: [
      { t: 'h1', text: `CPNP notification data sheet: ${p.name}` },
      { t: 'p', tone: 'warn', text: 'Data to copy into the portal. Nothing is submitted by the software. Fields follow Article 13(1)(a) to (h) of Regulation 1223/2009 and the Commission CPNP user guide (last updated 24 May 2017); the current portal screens are not verified here, so check them before use.' },
      ...front(a, p, packs, hash, generated, `CPNP notification data sheet, ${p.name}`),
      { t: 'table', head: ['Field', 'Value', 'Source'], rows: [
        ['Category and name(s) of the product', `${p.name}. Category: perfumes and fragrances (category levels 1 to 3 chosen in the portal); name as brand, line and specific name including function, with language`, 'Art. 13(1)(a); CPNP guide, general information'],
        ['Responsible Person: name and address where the PIF is readily accessible', '[FILL IN]', 'Art. 13(1)(b)'],
        ['Country of origin, if imported', '[FILL IN or not applicable]; and the end date of responsibility if imported into the Community', 'Art. 13(1)(c); CPNP guide'],
        ['Member State in which the product is to be placed on the market (first placing)', '[FILL IN]', 'Art. 13(1)(d)'],
        ['Contact details of a physical person to contact in case of necessity', '[FILL IN]', 'Art. 13(1)(e)'],
        ['Presence of substances in the form of nanomaterials: identification (including INCI name) and reasonably foreseeable exposure conditions', '[FILL IN: none declared by suppliers? confirm]', 'Art. 13(1)(f)'],
        ['Name and CAS or EC number of substances classified CMR category 1A or 1B under Part 3 of Annex VI to Regulation (EC) No 1272/2008', 'NOT CHECKED by the software. Check every ingredient against CLP Annex VI, Part 3.', 'Art. 13(1)(g)'],
        ['Frame formulation allowing prompt and appropriate medical treatment in the event of difficulties', '[FILL IN: select a predefined frame formulation, or give exact concentrations or concentration ranges]', 'Art. 13(1)(h); CPNP guide, product details'],
        ['Ethanol and/or isopropanol, % w/w', p.product.ethanolPercent === undefined ? '[FILL IN: required for all products, even where a frame formulation is used. Whole numbers are allowed, and below 1 % may be given as 1 %]' : `${p.product.ethanolPercent} % w/w, as recorded in tab 4b (whole numbers are allowed, and below 1 % may be given as 1 %)`, 'CPNP guide, Appendix, Rule 1'],
        ['Physical form; special applicator or packaging', 'Liquid; spray pump (confirm in the portal list)', 'CPNP guide, product details'],
        ['Intended for children under 3 years', 'No, unless the assessor states otherwise [confirm]', 'CPNP guide, general information'],
        ['Original labelling and, where reasonably legible, a photograph of the packaging, notified when the product is placed on the market', '[attach]', 'Art. 13(2)'],
        ['Updates', 'Update the notification without delay when the information changes (Art. 13(7)). For exact concentrations, an update is needed when the content changes by more than 5 (declared value below 30 %) or more than 10 (30 % or above)', 'Art. 13(7); CPNP guide, Appendix'],
        ['Fragrance allergens above 0.001 % (leave-on), for reference', a.allergens.filter((r) => r.declare).map((r) => r.inci).join(', ') || 'none in identified materials', 'Regulation (EU) 2023/1545'],
      ] },
      { t: 'h2', text: 'Composition (identified materials)' },
      { t: 'table', head: ['Material', 'CAS or constituents', 'INCI', 'Level in product', 'Concentration or range for notification (% w/w)'], rows: a.formulaMaterials.map((m) => [m.name, m.type === 'single' ? casCell(m) : `${m.constituents.length} constituents`, m.inci ?? '[FILL IN]', pct(levelOf(m)), '[FILL IN]']) },
      ...(a.notChecked.length ? [{ t: 'p', tone: 'warn', text: `Materials without a library entry or CAS (not listed above): ${a.notChecked.join(', ')}.` } as Block] : []),
    ],
  };
}

export function docSupplierTracker(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  const kinds = Object.keys(DOC_LABEL) as DocKind[];
  const rows = a.formulaMaterials.map((m) => {
    const need = requiredDocs(m.type);
    const cell = (k: DocKind) => (need.includes(k) ? DOC_STATUS_LABEL[m.documents.find((d) => d.kind === k)?.status ?? 'missing'] : 'n/a');
    return [m.name, m.supplier ?? '[set supplier]', m.type, m.verification ? `VERIFIED: ${m.verification.document}, ${m.verification.date}` : m.cas ? `UNVERIFIED CAS ${m.cas}` : 'NO CAS', ...kinds.map(cell), String(materialStatus(m).gaps)];
  });
  return {
    id: 'supplier-tracker', title: `Supplier document tracker: ${p.name}`, fileBase: `${slug(p.name)}-supplier-tracker`,
    header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p),
    blocks: [
      { t: 'h1', text: `Supplier document tracker: ${p.name}` },
      ...front(a, p, packs, hash, generated, `Supplier document tracker, ${p.name}`),
      { t: 'p', tone: 'muted', text: 'Naturals, mixtures and bases also need a composition. A gap counts each missing or only requested document, a missing CAS and a missing composition.' },
      ...(a.unmatched.length ? [{ t: 'p', tone: 'warn', text: `Formula lines with no library entry (nothing tracked): ${a.unmatched.map((l) => l.name).join(', ')}.` } as Block] : []),
      { t: 'table', head: ['Material', 'Supplier', 'Type', 'Identity', ...kinds.map((k) => DOC_LABEL[k]), 'Gaps'], rows },
    ],
  };
}

/** The assessor's roadmap: every stage with its status, evidence and references. A status only says whether a record exists. */
export function docStages(a: Analysis, p: Project, packs: Packs, hash: string, generated: string): DocModel {
  const { summary, states } = stageSummary(p, a, packs);
  const who = { owner: 'Owner', assessor: 'Assessor', both: 'Owner and assessor' } as const;
  return {
    id: 'stages-checklist', title: `Stages checklist: ${p.name}`, fileBase: `${slug(p.name)}-stages-checklist-DRAFT`,
    header: DRAFT_HEADER, footer: footerText(packs, hash, generated, p),
    blocks: [
      { t: 'h1', text: `Stages checklist: ${p.name}` },
      ...front(a, p, packs, hash, generated, `Stages checklist, ${p.name}`),
      { t: 'p', text: summaryLine(summary) },
      { t: 'p', tone: 'muted', text: 'Every stage that has to be done for the cosmetic product safety report and the product information file, in order. The status only says whether a record exists in the app. It never says that a stage is complete or safe, and it never concludes. SCCS page numbers are printed pages (PDF page = printed page + 4). Links need an internet connection; the URL is printed so that it survives printing.' },
      { t: 'h2', text: 'Stages' },
      {
        t: 'table', head: ['Stage', 'Who', 'Status', 'What to do', 'Evidence needed', 'Where to find the rule'],
        rows: STAGES.map((s) => [
          `${s.number} ${s.title}`,
          who[s.who],
          `${STATUS_LABEL[states[s.id].status]}. ${states[s.id].detail}`,
          s.steps.map((t, i) => `${i + 1}. ${t}`).join(' '),
          s.evidence.join('; '),
          s.refs.map((r) => { const x = resolveRef(r); return `${x.text} (${x.url ?? x.noLink})`; }).join('; '),
        ]),
      },
    ],
  };
}
