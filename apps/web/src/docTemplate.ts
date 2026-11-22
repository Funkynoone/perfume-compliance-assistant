/**
 * One template for every document. The assessor can change fonts, sizes, colours, the logo, an organisation line in the header and an extra
 * line in the footer by editing a JSON file (config/doc-template.json) and loading it in the Documents tab.
 * The DRAFT mark, the formula version, the data pack versions and the date are not part of the template: they cannot be switched off.
 */
export interface DocTemplate {
  /** font of body text and tables; the viewer must have it installed, otherwise Word and the browser substitute another */
  fontBody: string;
  fontHeading: string;
  bodySizePt: number;
  tableSizePt: number;
  headingColor: string;
  accentColor: string;
  /** organisation line shown above the DRAFT mark in every header */
  headerText: string;
  /** extra line at the start of every footer */
  footerText: string;
  /** PNG or JPEG as a data URL; empty for no logo */
  logoDataUrl: string;
  showToc: boolean;
  showPageNumbers: boolean;
  pageSize: 'A4' | 'Letter';
  marginMm: number;
}

export const DEFAULT_TEMPLATE: DocTemplate = {
  fontBody: 'Calibri', fontHeading: 'Calibri', bodySizePt: 11, tableSizePt: 8.5,
  headingColor: '#1F3864', accentColor: '#B42318', headerText: '', footerText: '', logoDataUrl: '',
  showToc: true, showPageNumbers: true, pageSize: 'A4', marginMm: 18,
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const FONT = /^[A-Za-z0-9][A-Za-z0-9 -]{0,59}$/;
const LOGO = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;
export const MAX_LOGO_CHARS = 700_000;

const range = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

/** Reads a template file. Anything invalid is refused with a message and replaced by the default for that key; unknown keys are reported. */
export function parseTemplate(text: string): { template: DocTemplate; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  let raw: Record<string, unknown>;
  try {
    const j = JSON.parse(text);
    if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('not an object');
    raw = j as Record<string, unknown>;
  } catch (e) {
    return { template: { ...DEFAULT_TEMPLATE }, errors: [`The template file is not valid JSON (${(e as Error).message}).`], warnings };
  }
  const t: DocTemplate = { ...DEFAULT_TEMPLATE };
  for (const k of Object.keys(raw)) {
    if (k.startsWith('_')) continue; // comments
    if (!(k in DEFAULT_TEMPLATE)) { warnings.push(`Unknown setting "${k}" ignored.`); continue; }
    const v = raw[k];
    const bad = (why: string) => errors.push(`"${k}": ${why}; the default is used.`);
    switch (k as keyof DocTemplate) {
      case 'fontBody': case 'fontHeading':
        if (typeof v === 'string' && FONT.test(v)) t[k as 'fontBody'] = v; else bad('use letters, digits, spaces and hyphens only (at most 60)');
        break;
      case 'bodySizePt': if (range(v, 8, 14)) t.bodySizePt = v; else bad('a number from 8 to 14'); break;
      case 'tableSizePt': if (range(v, 6, 12)) t.tableSizePt = v; else bad('a number from 6 to 12'); break;
      case 'marginMm': if (range(v, 10, 40)) t.marginMm = v; else bad('a number from 10 to 40'); break;
      case 'headingColor': case 'accentColor':
        if (typeof v === 'string' && HEX.test(v)) t[k as 'headingColor'] = v; else bad('a colour like #1F3864');
        break;
      case 'headerText': case 'footerText':
        if (typeof v === 'string' && v.length <= 200) t[k as 'headerText'] = v; else bad('text of at most 200 characters');
        break;
      case 'logoDataUrl':
        if (v === '' || (typeof v === 'string' && v.length <= MAX_LOGO_CHARS && LOGO.test(v))) t.logoDataUrl = v as string; else bad('empty, or a PNG or JPEG data URL under about 500 kB');
        break;
      case 'showToc': case 'showPageNumbers':
        if (typeof v === 'boolean') t[k as 'showToc'] = v; else bad('true or false');
        break;
      case 'pageSize': if (v === 'A4' || v === 'Letter') t.pageSize = v; else bad('"A4" or "Letter"'); break;
    }
  }
  return { template: t, errors, warnings };
}

export function templateToJson(t: DocTemplate): string {
  return JSON.stringify({ _note: 'Document template. Load it in the Documents tab. The DRAFT mark, formula version, data pack versions and date cannot be removed here.', ...t }, null, 2);
}

const KEY = 'pc-doc-template';
export function loadTemplate(): DocTemplate {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return parseTemplate(s).template;
  } catch { /* storage unavailable */ }
  return { ...DEFAULT_TEMPLATE };
}
export function saveTemplate(t: DocTemplate): boolean {
  try { localStorage.setItem(KEY, templateToJson(t)); return true; } catch { return false; }
}

/** Width and height in pixels of a PNG or JPEG, or null when it cannot be read. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset);
    return { width: dv.getUint32(16), height: dv.getUint32(20) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const m = bytes[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
      i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
    }
  }
  return null;
}

export function dataUrlBytes(url: string): { type: 'png' | 'jpg'; data: Uint8Array } | null {
  const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(url);
  if (!m) return null;
  const bin = atob(m[2]);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  return { type: m[1] === 'png' ? 'png' : 'jpg', data };
}
