import {
  AlignmentType, Document, ExternalHyperlink, Footer, Header, HeadingLevel, HeightRule, ImageRun, PageNumber, Packer, Paragraph, ShadingType, Table, TableCell, TableOfContents, TableRow, TextRun, WidthType,
} from 'docx';
import { DEFAULT_TEMPLATE, dataUrlBytes, imageSize, type DocTemplate } from './docTemplate';
import type { Block, DocModel } from './report';

const MUTED = '555555';
const WARN = '8A5A00';
const hex = (c: string) => c.replace('#', '').toUpperCase();
const mmToTwip = (mm: number) => Math.round(mm * 56.7);

function blockToDocx(b: Block, t: DocTemplate): (Paragraph | Table | TableOfContents)[] {
  const tableSz = Math.round(t.tableSizePt * 2);
  const cell = (text: string, bold = false): TableCell => new TableCell({
    shading: bold ? { type: ShadingType.CLEAR, fill: 'E8EAEE', color: 'auto' } : undefined,
    children: [new Paragraph({ children: [new TextRun({ text, bold, size: tableSz })] })],
  });
  switch (b.t) {
    case 'h1': return [new Paragraph({ text: b.text, heading: HeadingLevel.HEADING_1, spacing: { after: 160 } })];
    case 'h2': return [new Paragraph({ text: b.text, heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 100 }, keepNext: true })];
    case 'h3': return [new Paragraph({ text: b.text, heading: HeadingLevel.HEADING_3, spacing: { before: 160, after: 60 }, keepNext: true })];
    case 'p': return [new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: b.text, color: b.tone === 'fail' ? hex(t.accentColor) : b.tone === 'warn' ? WARN : b.tone === 'muted' ? MUTED : undefined, bold: b.tone === 'fail', italics: b.tone === 'muted' })] })];
    case 'table': return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [new TableRow({ tableHeader: true, cantSplit: true, children: b.head.map((h) => cell(h, true)) }), ...b.rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c) => cell(c)) }))],
      }),
      new Paragraph({ text: '' }),
    ];
    case 'fill': return [
      new Paragraph({ keepNext: true, children: [new TextRun({ text: 'FILL IN: ', bold: true, color: WARN }), new TextRun({ text: b.label })] }),
      ...(b.hint ? [new Paragraph({ keepNext: true, children: [new TextRun({ text: b.hint, italics: true, color: MUTED })] })] : []),
      new Paragraph({ text: '[                                                                                    ]', spacing: { after: 160 } }),
    ];
    case 'check': return b.items.map((i) => new Paragraph({ children: [new TextRun({ text: `☐  ${i}` })], spacing: { after: 60 }, indent: { left: 360, hanging: 360 } }));
    case 'list': return b.items.map((i, k) => new Paragraph({ children: [new TextRun({ text: `${b.numbered ? `${k + 1}.` : '•'}\t${i}` })], spacing: { after: 60 }, indent: { left: 400, hanging: 400 }, tabStops: [{ type: 'left' as never, position: 400 }] }));
    case 'fields': return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: b.labels.map((l) => new TableRow({
          height: { value: 620, rule: HeightRule.ATLEAST }, cantSplit: true,
          children: [
            new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.CLEAR, fill: 'E8EAEE', color: 'auto' }, children: [new Paragraph({ children: [new TextRun({ text: l, bold: true, size: tableSz + 2 })] })] }),
            new TableCell({ width: { size: 65, type: WidthType.PERCENTAGE }, children: [new Paragraph({ text: '' })] }),
          ],
        })),
      }),
      new Paragraph({ text: '' }),
    ];
    case 'refs': return [
      new Paragraph({ keepNext: true, spacing: { before: 60, after: 20 }, children: [new TextRun({ text: 'Where to find the rule', bold: true, size: 18, color: MUTED })] }),
      ...b.items.map((i) => new Paragraph({
        indent: { left: 360 }, spacing: { after: 20 },
        children: [
          ...(i.url
            ? [new ExternalHyperlink({ link: i.url, children: [new TextRun({ text: i.text, size: 18, color: '1F4E9C', underline: {} })] }), new TextRun({ text: ` (${i.url})`, size: 14, color: MUTED })]
            : [new TextRun({ text: `${i.text}${i.note ? ` (${i.note})` : ''}`, size: 18 })]),
        ],
      })),
    ];
    case 'toc': return t.showToc ? [
      new Paragraph({ text: 'Contents', heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } }),
      new Paragraph({ children: [new TextRun({ text: 'In Word: right-click the list and choose Update field to fill in the page numbers.', italics: true, color: MUTED, size: 16 })] }),
      new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '2-3' }),
    ] : [];
  }
}

function buildDoc(d: DocModel, t: DocTemplate): Document {
  const logo = t.logoDataUrl ? dataUrlBytes(t.logoDataUrl) : null;
  const size = logo ? imageSize(logo.data) : null;
  const logoH = 40;
  const logoW = size ? Math.round((size.width / size.height) * logoH) : 120;
  const headerKids: Paragraph[] = [
    ...(logo ? [new Paragraph({ children: [new ImageRun({ type: logo.type, data: logo.data, transformation: { width: Math.min(logoW, 240), height: logoH } })] })] : []),
    ...(t.headerText ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: t.headerText, size: 18 })] })] : []),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: d.header, bold: true, color: hex(t.accentColor) })] }),
  ];
  const footerKids: Paragraph[] = [
    ...(t.footerText ? [new Paragraph({ children: [new TextRun({ text: t.footerText, size: 14, color: MUTED })] })] : []),
    new Paragraph({ children: [new TextRun({ text: d.footer, size: 14, color: MUTED })] }),
    ...(t.showPageNumbers ? [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: ['Page ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], size: 16 })] })] : []),
  ];
  const w = t.pageSize === 'A4' ? { width: 11906, height: 16838 } : { width: 12240, height: 15840 };
  const m = mmToTwip(t.marginMm);
  const hc = hex(t.headingColor);
  return new Document({
    title: d.title,
    features: { updateFields: t.showToc },
    styles: {
      default: {
        document: { run: { font: t.fontBody, size: Math.round(t.bodySizePt * 2) } },
        heading1: { run: { font: t.fontHeading, size: 36, bold: true, color: hc } },
        heading2: { run: { font: t.fontHeading, size: 28, bold: true, color: hc } },
        heading3: { run: { font: t.fontHeading, size: 24, bold: true, color: hc } },
      },
    },
    sections: [{
      properties: { page: { size: w, margin: { top: m + 600, bottom: m + 400, left: m, right: m } } },
      headers: { default: new Header({ children: headerKids }) },
      footers: { default: new Footer({ children: footerKids }) },
      children: d.blocks.flatMap((b) => blockToDocx(b, t)),
    }],
  });
}

export async function toDocxBlob(d: DocModel, t: DocTemplate = DEFAULT_TEMPLATE): Promise<Blob> {
  return Packer.toBlob(buildDoc(d, t));
}

export async function toDocxBuffer(d: DocModel, t: DocTemplate = DEFAULT_TEMPLATE): Promise<Uint8Array> {
  return Packer.toBuffer(buildDoc(d, t));
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Standalone HTML with print CSS. Printing it to PDF (Chrome or Edge: Save as PDF) gives the PDF output. */
export function toHtml(d: DocModel, t: DocTemplate = DEFAULT_TEMPLATE): string {
  let n = 0;
  const heads: { id: string; level: number; text: string; pos: number }[] = [];
  const tocAt = d.blocks.findIndex((b) => b.t === 'toc');
  d.blocks.forEach((b, i) => { if ((b.t === 'h2' || b.t === 'h3') && i > tocAt) heads.push({ id: `h${++n}`, level: b.t === 'h2' ? 2 : 3, text: b.text, pos: i }); });
  const idOf = (i: number) => heads.find((h) => h.pos === i)?.id;
  const body = d.blocks.map((b, i) => {
    switch (b.t) {
      case 'h1': return `<h1>${esc(b.text)}</h1>`;
      case 'h2': return `<h2${idOf(i) ? ` id="${idOf(i)}"` : ''}>${esc(b.text)}</h2>`;
      case 'h3': return `<h3${idOf(i) ? ` id="${idOf(i)}"` : ''}>${esc(b.text)}</h3>`;
      case 'p': return `<p class="${b.tone ?? ''}">${esc(b.text)}</p>`;
      case 'table': return `<table><thead><tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      case 'fill': return `<div class="fill"><b>FILL IN:</b> ${esc(b.label)}${b.hint ? `<br><i>${esc(b.hint)}</i>` : ''}<div class="box"></div></div>`;
      case 'check': return `<ul class="check">${b.items.map((x) => `<li>☐ ${esc(x)}</li>`).join('')}</ul>`;
      case 'list': return b.numbered ? `<ol>${b.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : `<ul>${b.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
      case 'fields': return `<table class="fields"><tbody>${b.labels.map((l) => `<tr><th>${esc(l)}</th><td></td></tr>`).join('')}</tbody></table>`;
      case 'refs': return `<div class="refs"><b>Where to find the rule</b><ul>${b.items.map((i) => `<li>${i.url ? `<a href="${esc(i.url)}">${esc(i.text)}</a> <span class="url">(${esc(i.url)})</span>` : `${esc(i.text)}${i.note ? ` <span class="url">(${esc(i.note)})</span>` : ''}`}</li>`).join('')}</ul></div>`;
      case 'toc': return t.showToc && heads.length ? `<nav><h2>Contents</h2><ul class="toc">${heads.map((h) => `<li class="l${h.level}"><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ul></nav>` : '';
    }
  }).join('\n');
  const logo = LOGO_OK(t.logoDataUrl) ? `<img class="logo" alt="" src="${t.logoDataUrl}">` : '';
  const page = t.pageSize === 'A4' ? 'A4' : 'letter';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>
@page{size:${page};margin:${t.marginMm + 8}mm ${t.marginMm}mm ${t.marginMm + 4}mm;${t.showPageNumbers ? '@bottom-right{content:"Page " counter(page) " of " counter(pages);font:8pt Arial,sans-serif;color:#555}' : ''}}
body{font:${t.bodySizePt}pt/1.4 "${t.fontBody}",Calibri,Arial,sans-serif;color:#111;margin:0}
.hdr{position:fixed;top:0;left:0;right:0;text-align:center;font-size:9pt;border-bottom:1px solid ${t.accentColor};padding:3mm 0}
.hdr .org{font-weight:400;color:#111;margin-bottom:1mm}
.hdr .draft{font-weight:700;color:${t.accentColor}}
.logo{position:absolute;left:0;top:2mm;height:10mm}
.ftr{position:fixed;bottom:0;left:0;right:0;font-size:7.5pt;color:#555;border-top:1px solid #aaa;padding-top:2mm}
main{padding:12mm 0}
h1,h2,h3{font-family:"${t.fontHeading}",Calibri,Arial,sans-serif;color:${t.headingColor}}
h1{font-size:18pt}h2{font-size:14pt;margin-top:1.4em;break-after:avoid}h3{font-size:12pt;break-after:avoid}
table{border-collapse:collapse;width:100%;font-size:${t.tableSizePt}pt;margin:6px 0 12px}
th,td{border:1px solid #999;padding:3px 5px;text-align:left;vertical-align:top}th{background:#e8eaee}
thead{display:table-header-group}tr{break-inside:avoid}
table.fields th{width:35%;font-size:${t.tableSizePt + 1}pt}table.fields td{height:11mm}
.fail{color:${t.accentColor};font-weight:700}.warn{color:#8a5a00}.muted{color:#555;font-style:italic}
.refs{margin:4px 0 8px 12px;font-size:${Math.max(7, t.tableSizePt)}pt;color:#333;break-inside:avoid}.refs ul{margin:2px 0;padding-left:16px}.refs .url{color:#555;font-size:7pt;word-break:break-all}.refs a{color:#1f4e9c}
.fill{margin:8px 0;break-inside:avoid}.box{border:1px solid #777;height:32mm;margin-top:3px}
ul.check,ul.toc{list-style:none;padding-left:0}ul.toc li.l3{padding-left:14px}ul.toc a{color:inherit;text-decoration:none}
</style></head><body><div class="hdr">${logo}${t.headerText ? `<div class="org">${esc(t.headerText)}</div>` : ''}<div class="draft">${esc(d.header)}</div></div><div class="ftr">${t.footerText ? `${esc(t.footerText)}<br>` : ''}${esc(d.footer)}</div><main>${body}</main></body></html>`;
}

const LOGO_OK = (u: string) => /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u);

export function printAsPdf(d: DocModel, t: DocTemplate = DEFAULT_TEMPLATE): void {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  frame.srcdoc = toHtml(d, t);
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60000);
  };
}

export function download(blob: Blob, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
