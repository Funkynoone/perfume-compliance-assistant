/**
 * Label wording, English and Dutch side by side. Resource file: label text does not live in the code that builds the documents.
 *
 * Every Dutch string carries where it comes from. NONE is confirmed by a person yet, so every document marks every Dutch string
 * "Translation to be checked by a native speaker and the NVWA position" until `confirmed` is filled in here. Machine translation is
 * never presented as verified legal wording; the kinds below say what each Dutch string really is.
 */
export type NlKind = 'regulation' | 'clp' | 'nvwa' | 'own';

export const NL_KIND_TEXT: Record<NlKind, string> = {
  regulation: 'extract of the official Dutch text of Regulation (EC) No 1223/2009',
  clp: 'official Dutch wording of CLP Annex IV (a model only: CLP does not apply to finished cosmetics)',
  nvwa: 'wording used on the NVWA label checklist',
  own: 'own translation, not official',
};

export const NL_CHECK = 'Translation to be checked by a native speaker and the NVWA position.';

export interface LabelString {
  id: string;
  en: string;
  nl: string;
  kind: NlKind;
  /** provision the item rests on */
  basis: string;
  /** set only when a person has confirmed the Dutch; until then the documents say it is to be checked */
  confirmed?: { by: string; date: string };
}

/** What the document shows in the "Dutch status" column of a row. */
export function nlStatus(s: Pick<LabelString, 'kind' | 'confirmed'>): string {
  if (s.confirmed) return `Confirmed by ${s.confirmed.by} on ${s.confirmed.date} (${NL_KIND_TEXT[s.kind]}).`;
  return `${NL_CHECK} Source: ${NL_KIND_TEXT[s.kind]}.`;
}

/** The items of Article 19(1), points (a) to (g), in English and in the Dutch text of the Regulation. */
export const LABEL_ITEMS: LabelString[] = [
  { id: 'a', basis: 'Article 19(1)(a)', kind: 'regulation',
    en: 'Name or registered name and address of the Responsible Person; country of origin for imported products',
    nl: 'De naam of de handelsnaam en het adres van de verantwoordelijke persoon; voor geïmporteerde cosmetische producten het land van oorsprong' },
  { id: 'b', basis: 'Article 19(1)(b)', kind: 'regulation',
    en: 'Nominal content at the time of packaging, by weight or by volume',
    nl: 'De nominale inhoud op het tijdstip van verpakking, aangegeven in gewicht of volume' },
  { id: 'c', basis: 'Article 19(1)(c)', kind: 'regulation',
    en: 'Date of minimum durability, preceded by the Annex VII symbol (point 3) or the words "best used before the end of"; month and year, or day, month and year. If durability exceeds 30 months: the period after opening, with the Annex VII symbol (point 2)',
    nl: 'Minimale houdbaarheidsdatum, voorafgegaan door het symbool van bijlage VII (punt 3) of de woorden „bij voorkeur te gebruiken vóór eind …”; maand en jaar, dan wel dag, maand en jaar. Bij meer dan dertig maanden houdbaarheid: de duur na opening, met het symbool van bijlage VII (punt 2)' },
  { id: 'd', basis: 'Article 19(1)(d)', kind: 'regulation',
    en: 'Particular precautions to be observed in use, at least those given in Annexes III to VI',
    nl: 'De bijzondere voorzorgen in verband met het gebruik, en ten minste die welke zijn aangegeven in de bijlagen III tot en met VI' },
  { id: 'e', basis: 'Article 19(1)(e)', kind: 'regulation',
    en: 'Batch number of manufacture or the reference identifying the product',
    nl: 'Het nummer van de productiecharge of de referentie die het mogelijk maakt het cosmetische product te identificeren' },
  { id: 'f', basis: 'Article 19(1)(f)', kind: 'regulation',
    en: 'Function of the product, unless clear from its presentation',
    nl: 'De functie van het cosmetische product, behalve wanneer deze blijkt uit de aanbiedingsvorm ervan' },
  { id: 'g', basis: 'Article 19(1)(g) and (6)', kind: 'regulation',
    en: 'List of ingredients, preceded by the term "ingredients", with the common ingredient name (INCI); "parfum" or "aroma" for perfume compositions; the Annex III substances named in addition',
    nl: 'Een lijst van ingrediënten, voorafgegaan door de term „ingredients”, met de gemeenschappelijke benaming (INCI); „parfum” of „aroma” voor parfumcomposities; de stoffen van bijlage III vermeld in aanvulling daarop' },
];

/** Print-ready lines for a fine fragrance, with fill-in fields. */
export const LABEL_LINES: LabelString[] = [
  { id: 'rp', basis: 'Article 19(1)(a)', kind: 'own',
    en: 'Responsible Person: [name, address]', nl: 'Verantwoordelijke persoon: [naam, adres]' },
  { id: 'content', basis: 'Article 19(1)(b)', kind: 'own',
    en: 'Content: [xx] ml', nl: 'Inhoud: [xx] ml' },
  { id: 'durability', basis: 'Article 19(1)(c)', kind: 'regulation',
    en: 'Best used before the end of: [month/year]', nl: 'Bij voorkeur te gebruiken vóór eind: [maand/jaar]' },
  { id: 'batch', basis: 'Article 19(1)(e)', kind: 'nvwa',
    en: 'Batch number: [number]', nl: 'Batch- of codenummer: [nummer]' },
  { id: 'function', basis: 'Article 19(1)(f), only if not clear from the presentation', kind: 'own',
    en: 'Fine fragrance (eau de parfum), for application to the skin', nl: 'Parfum (eau de parfum), voor gebruik op de huid' },
  { id: 'ingredients', basis: 'Article 19(1)(g)', kind: 'regulation',
    en: 'Ingredients: [INCI list, see below]', nl: 'Ingredients: [INCI-lijst, zie hieronder]' },
];

/** Precautions the assessor may adopt. None is required by an Annex III to VI wording column for the golden formula; see the label pack. */
export const STANDARD_PRECAUTIONS: LabelString[] = [
  { id: 'children', basis: 'CLP Annex IV, P102 (model only)', kind: 'clp',
    en: 'Keep out of reach of children.', nl: 'Buiten bereik van kinderen houden.' },
  { id: 'eyes', basis: 'common practice, no provision', kind: 'own',
    en: 'Avoid contact with eyes.', nl: 'Contact met de ogen vermijden.' },
  { id: 'flammable-word', basis: 'no provision; whether and how to warn is the manufacturer\'s assessment (Cosmetics Europe 2011, IV.b)', kind: 'own',
    en: 'Flammable.', nl: 'Ontvlambaar.' },
  { id: 'flammable-p210', basis: 'CLP Annex IV, P210 (model only)', kind: 'clp',
    en: 'Keep away from heat, hot surfaces, sparks, open flames and other ignition sources. No smoking.',
    nl: 'Verwijderd houden van warmte, hete oppervlakken, vonken, open vuur en andere ontstekingsbronnen. Niet roken.' },
];

/** Terms of the ingredient list that are fixed by Article 19(1)(g). */
export const INGREDIENT_TERMS = { heading: 'Ingredients', perfume: 'Parfum', alsoAllowed: 'Aroma', notAllowed: 'Fragrance', nano: 'nano' } as const;

export interface LanguageRow { item: string; dutch: 'required' | 'no language rule' | 'INCI'; basis: string }

/**
 * Which items must be in Dutch on a label for the Dutch market. Sources, all read on 18 and 19 Oct 2026 (docs/rules.md section 16):
 * Regulation (EC) No 1223/2009 Article 19(5); Warenwetbesluit cosmetische producten 2011 (BWBR0029746) Article 3(2);
 * NVWA checklist etiketteringsverplichtingen cosmetica.
 */
export const LANGUAGE_RULE: LanguageRow[] = [
  { item: '(a) name and address of the Responsible Person, country of origin', dutch: 'no language rule', basis: 'Not among the items of Article 19(5) of the Regulation or of Article 3(2) of the Warenwetbesluit.' },
  { item: '(b) nominal content', dutch: 'required', basis: 'Article 19(5) leaves (b), (c), (d) and (f) to the Member State; Warenwetbesluit Article 3(2): in any case in Dutch.' },
  { item: '(c) date of minimum durability or period after opening', dutch: 'required', basis: 'Same: Article 19(5) and Warenwetbesluit Article 3(2).' },
  { item: '(d) particular precautions (Annexes III to VI, other precautions)', dutch: 'required', basis: 'Same: Article 19(5) and Warenwetbesluit Article 3(2).' },
  { item: '(e) batch number or reference', dutch: 'no language rule', basis: 'Not among the items of Article 19(5) or Article 3(2).' },
  { item: '(f) function of the product (unless clear from its presentation)', dutch: 'required', basis: 'Same: Article 19(5) and Warenwetbesluit Article 3(2).' },
  { item: '(g) list of ingredients', dutch: 'INCI', basis: 'Not among the items of Article 19(5). Article 19(6): common ingredient name (INCI). The heading "ingredients", and "parfum"/"aroma", are the terms of the Regulation, also in its Dutch text.' },
  { item: 'Paragraphs 2, 3 and 4 of Article 19 (leaflet, notice, loose products)', dutch: 'required', basis: 'Article 19(5) and Warenwetbesluit Article 3(2) name paragraphs 2 to 4.' },
];
