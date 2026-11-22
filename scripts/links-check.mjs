// Development only, not shipped. Requests every URL of the stages guide and reports failures.
//   npm run links:check
// EUR-Lex answers scripted requests with an empty page (HTTP 202, a bot check), so its links cannot be verified here:
// they are listed for a manual check in a browser. The stages guide says on which date each link was last opened.
import { LINKS_CHECKED, NOG_PDF_OFFSET, SOURCES, STAGE_DATA, resolveRef } from '../apps/web/src/stageData.ts';

const MANUAL_HOSTS = ['eur-lex.europa.eu'];
const urls = new Map(); // url -> where it is used
for (const s of STAGE_DATA) for (const r of s.refs) {
  const x = resolveRef(r);
  if (x.url) urls.set(x.url, [...(urls.get(x.url) ?? []), `${s.id}: ${x.text}`]);
}
for (const src of Object.values(SOURCES)) if (src.url && !urls.has(src.url)) urls.set(src.url, [`source: ${src.title}`]);

let failed = 0;
const manual = [];
for (const [url, where] of urls) {
  const host = new URL(url).host;
  if (MANUAL_HOSTS.includes(host)) { manual.push(url); continue; }
  const base = url.split('#')[0]; // the #page= part is not sent to a server
  try {
    const r = await fetch(base, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0', Range: 'bytes=0-1023' }, signal: AbortSignal.timeout(30000) });
    const type = r.headers.get('content-type') ?? '';
    let ok = r.status === 200 || r.status === 206;
    let extra = `${r.status} ${type.split(';')[0]}`;
    if (ok && /\.pdf($|\?)|renditions\/pdf/.test(base)) {
      const head = new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5));
      ok = head.startsWith('%PDF');
      extra += ok ? ' (PDF)' : ` (not a PDF: "${head}")`;
    }
    console.log(`${ok ? 'OK    ' : 'FAIL  '}${url}  ${extra}`);
    if (!ok) { failed++; console.log(`      used by: ${where.slice(0, 3).join(' | ')}`); }
  } catch (e) {
    failed++;
    console.log(`FAIL  ${url}  ${e.message}\n      used by: ${where.slice(0, 3).join(' | ')}`);
  }
}
console.log(`\n${urls.size} distinct links, ${failed} failed, ${manual.length} to check by hand (EUR-Lex blocks scripted requests):`);
for (const u of manual) console.log(`  manual  ${u}`);
console.log(`\nLast opened by a person or script: ${LINKS_CHECKED}. Page jumps: SCCS links end in #page=printed page + ${NOG_PDF_OFFSET}.`);
process.exit(failed ? 1 : 0);
