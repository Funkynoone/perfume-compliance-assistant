import type { Analysis, Packs } from './analysis';
import { INGREDIENT_TERMS, LABEL_ITEMS, LABEL_LINES, LANGUAGE_RULE, NL_CHECK, STANDARD_PRECAUTIONS, nlStatus, type LabelString, type NlKind } from './labelStrings';
import type { Block } from './report';

const NL_HEAD = ['English', 'Nederlands', 'Basis', 'Dutch status'];
const rowOf = (s: LabelString): string[] => [s.en, s.nl, s.basis, nlStatus(s)];

/** Banner shown above every table that carries Dutch text. */
export const nlBanner = (): Block => ({ t: 'p', tone: 'warn', text: `Every Dutch string below is marked: ${NL_CHECK} Nothing here is confirmed legal wording until a person has checked it.` });

const PRESENCE = /presence of the substance|aanwezigheid van de stof/i;
const NOISE = /^[()a-z\s,.\-–—]*$/i; // product-type letters such as "(a) (b)"

export interface PrecautionRow { en: string; nl: string; basis: string; kind: NlKind; nlLoaded: boolean }

/**
 * Precautions from Annexes III to VI for the substances in the formula, in the English text and in the official Dutch text of the Regulation.
 * Column "wording of conditions of use and warnings" is the label wording of Article 19(1)(d). A condition in column "Other" is not label wording:
 * it is listed so that the assessor decides. The allergen clause of column "Other" (list in the ingredients) is handled by the ingredient list.
 */
export function annexPrecautions(a: Analysis, packs: Packs): PrecautionRow[] {
  const out: PrecautionRow[] = [];
  const seen = new Set<string>();
  for (const f of a.annex) {
    if (f.annex === 'II') continue;
    const en = packs.annexes.records.find((r) => r.annex === f.annex && r.ref === f.ref);
    if (!en) continue;
    const nl = packs.annexesNl?.records.find((r) => r.annex === f.annex && r.ref === f.ref);
    const name = f.names[0] ?? en.names[0] ?? '';
    const add = (kind: 'wording' | 'condition', enLines: string[], nlLines: string[] | undefined) => {
      const e = enLines.join(' ').trim();
      if (!e || seen.has(`${f.key}|${kind}|${e}`)) return;
      seen.add(`${f.key}|${kind}|${e}`);
      out.push({
        en: e,
        nl: nlLines?.length ? nlLines.join(' ').trim() : '[the official Dutch text is not loaded for this entry]',
        basis: kind === 'wording'
          ? `Annex ${f.annex} entry ${f.ref} (${name}), column "wording of conditions of use and warnings": label wording under Article 19(1)(d)`
          : `Annex ${f.annex} entry ${f.ref} (${name}), column "Other": a condition of use, not label wording; the assessor decides whether a warning is needed`,
        kind: 'regulation', nlLoaded: !!nlLines?.length,
      });
    };
    if (en.wording.length) add('wording', en.wording, nl?.wording);
    const other = en.other.filter((l) => !NOISE.test(l) || /\w{4,}/.test(l));
    if (other.length && !other.some((l) => PRESENCE.test(l))) add('condition', other, nl?.other.filter((l) => !NOISE.test(l) || /\w{4,}/.test(l)));
  }
  return out;
}

/** Table of precautions: from the Annexes (official Dutch text) and the standard lines the assessor may adopt. */
export function precautionsTable(a: Analysis, packs: Packs): Block[] {
  const fromAnnex = annexPrecautions(a, packs);
  const rows = [
    ...fromAnnex.map((r) => [r.en, r.nl, r.basis, r.nlLoaded ? nlStatus({ kind: 'regulation' }) : `${NL_CHECK} No Dutch text loaded.`]),
    ...STANDARD_PRECAUTIONS.map(rowOf),
  ];
  return [
    { t: 'p', tone: 'muted', text: fromAnnex.some((r) => r.basis.includes('label wording'))
      ? 'Annex wording is listed first, as printed in the Regulation. The assessor accepts, changes or deletes each line.'
      : 'None of the substances found in Annexes III to VI carries label wording in the column "wording of conditions of use and warnings". The lines below are conditions to consider and standard lines the assessor may adopt.' },
    { t: 'table', head: NL_HEAD, rows },
    { t: 'p', tone: 'muted', text: 'Flammability: no EU provision prescribes wording. Finished cosmetics are outside CLP (Regulation 1272/2008, Article 1(5)(c), which still cites Directive 76/768/EEC; Regulation 1223/2009 Article 38 reads that reference as this Regulation). Cosmetics Europe guidelines 2011, section IV.b: flammability labelling of non-aerosol cosmetics is "recommended but not regulated", the manufacturer assesses the hazard, and a warning must follow the Cosmetics Regulation lettering rules. The two flammability lines above borrow the CLP P210 sentence only as a model. A pump spray is not an aerosol dispenser in the sense of Directive 75/324/EEC Article 2 (a container holding a gas compressed, liquefied or dissolved under pressure); the aerosol labelling rules apply only if the product is sold in such a container.' },
  ];
}

/** The ingredient list draft and the rules it follows, each with its provision. */
export function ingredientBlocks(a: Analysis): Block[] {
  const declared = a.allergens.filter((r) => r.declare).sort((x, y) => y.level - x.level);
  const names = declared.map((r) => r.inci.toUpperCase());
  return [
    { t: 'p', text: `${INGREDIENT_TERMS.heading}: ALCOHOL DENAT., [denaturant from the supplier SDS], [water and other ingredients, if any], ${INGREDIENT_TERMS.perfume.toUpperCase()}, ${names.join(', ') || '[no allergen above threshold in identified materials]'}` },
    { t: 'p', tone: 'muted', text: 'INCI names are the same on the English and the Dutch label. They are not translated.' },
    { t: 'list', numbered: true, items: [
      'Heading: the list is preceded by the term "ingredients" (Regulation (EC) No 1223/2009, Article 19(1)(g)). The Dutch text of the Regulation keeps the English word „ingredients”.',
      `Perfume compositions and their raw materials are named "${INGREDIENT_TERMS.perfume}" or "${INGREDIENT_TERMS.alsoAllowed}" (Article 19(1)(g)). "${INGREDIENT_TERMS.notAllowed}" is not a term of the Regulation.`,
      'The substances for which column "Other" of Annex III requires it are named in addition to Parfum (Article 19(1)(g)): above 0.001 % in leave-on products (Regulation (EU) 2023/1545).',
      'Order: descending weight at the time of addition; ingredients below 1 % may follow in any order after those above 1 % (Article 19(1)(g)).',
      'Names: the common ingredient name of the glossary (INCI); where there is none, a generally accepted nomenclature (Article 19(6), Article 33). Nanomaterials are followed by "(nano)" (Article 19(1)(g)).',
      'Solvents and carriers that are added to the product (denatured ethanol) are listed; those inside the perfume composition are covered by Parfum (Cosmetics Europe labelling guidelines 2011, section III.3: secondary source).',
      'OPEN POINT: the text does not say whether an allergen above 1 % goes by weight among the other ingredients or after Parfum. The draft lists them after Parfum in descending order, which is common practice, not a provision. The assessor decides.',
      'OPEN POINT: INCI names are taken from the Annex III glossary names in the data pack and were not checked against CosIng.',
    ] },
  ];
}

/** Everything of the label pack that concerns language and wording. */
export function labelWordingBlocks(a: Analysis, packs: Packs): Block[] {
  return [
    { t: 'h2', text: 'Language of the label for the Dutch market' },
    { t: 'p', text: 'Regulation (EC) No 1223/2009, Article 19(5): the language of the information in points (b), (c), (d) and (f) of paragraph 1 and in paragraphs 2, 3 and 4 is determined by the law of the Member State where the product is made available to the end user. Warenwetbesluit cosmetische producten 2011 (BWBR0029746), Article 3(2): these items are "in ieder geval gesteld in de Nederlandse taal", that is, at least in Dutch. The NVWA checklist for cosmetic labels lists function, instructions for use, warnings or special precautions, content and durability as items that must also be in Dutch.' },
    { t: 'p', tone: 'muted', text: 'An English-only label is therefore not enough. The words "in ieder geval" (at least) suggest that English may be added next to the Dutch; that is a reading of the text, not a statement by the NVWA. The NVWA position on the label is still to be confirmed.' },
    { t: 'table', head: ['Item of Article 19(1)', 'Dutch on the label', 'Basis'], rows: LANGUAGE_RULE.map((r) => [r.item, r.dutch === 'required' ? 'REQUIRED' : r.dutch === 'INCI' ? 'INCI names' : 'no language rule', r.basis]) },
    { t: 'h2', text: 'What the label must show: English and Dutch side by side' },
    nlBanner(),
    { t: 'table', head: NL_HEAD, rows: LABEL_ITEMS.map(rowOf) },
    { t: 'h2', text: 'Print-ready lines with fields to fill in' },
    { t: 'table', head: NL_HEAD, rows: LABEL_LINES.map(rowOf) },
    { t: 'fill', label: 'Batch number format' },
    { t: 'fill', label: 'Bottle size(s) in ml' },
    { t: 'h2', text: 'Precautions, English and Dutch' },
    nlBanner(),
    ...precautionsTable(a, packs),
  ];
}
