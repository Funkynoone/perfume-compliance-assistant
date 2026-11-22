// End-to-end check of the packaged app in real Edge and Chrome on Windows.
// Usage: node scripts/e2e-windows.mjs <path-to-PerfumeCompliance.html> [msedge|chrome|both] [--url http://localhost:8765/]
// Uses playwright-core with the browsers already installed (no browser download).
import { chromium } from 'playwright-core';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const file = resolve(args[0] ?? 'release/PerfumeCompliance.html');
const which = args.find((a) => ['msedge', 'chrome', 'both'].includes(a)) ?? 'both';
const urlArg = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const channels = which === 'both' ? ['msedge', 'chrome'] : [which];
const target = urlArg ?? pathToFileURL(file).href;

let failures = 0;
const log = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failures++; };

async function launch(channel, dir, downloadsPath) {
  return chromium.launchPersistentContext(dir, { channel, headless: true, acceptDownloads: true, downloadsPath, args: ['--no-first-run'] });
}

async function run(channel) {
  console.log(`\n=== ${channel} :: ${target} ===`);
  const dir = mkdtempSync(join(tmpdir(), `pc-profile-${channel}-`));
  const dl = mkdtempSync(join(tmpdir(), `pc-dl-${channel}-`));
  const errors = [];
  let ctx = await launch(channel, dir, dl);
  try {
    let page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url().slice(0, 80)}`));
    log(true, `browser ${ctx.browser()?.version() ?? ''}`);

    await page.goto(target);
    await page.getByRole('heading', { name: 'Perfume Compliance Assistant' }).waitFor({ timeout: 15000 });
    log(true, 'app opens and renders');
    log(await page.evaluate(() => window.isSecureContext), `secure context (File System Access available): ${await page.evaluate(() => window.isSecureContext)} ; showDirectoryPicker ${await page.evaluate(() => typeof window.showDirectoryPicker)}`);

    const footer = await page.locator('footer').innerText();
    log(/built \d{4}-\d{2}-\d{2}/.test(footer) && /IFRA 51/.test(footer) && /EU Annexes/.test(footer), `footer shows build date and pack versions: "${footer.slice(0, 160)}"`);

    await page.getByRole('button', { name: 'Load example formula' }).click();
    await page.waitForFunction(() => /Lines\s*51/.test(document.querySelector('main').innerText), null, { timeout: 15000 });
    await page.getByRole('tab', { name: '3 Results' }).click();
    const res = await page.locator('main').innerText();
    log(/Isoeugenol 0\.0604 % against 0\.0200 %/.test(res), 'Results: isoeugenol 0.0604 % against 0.0200 % is shown as a legal-limit failure');
    log(/Annex check: full, 2388 entries, regulation consolidated on 2026-05-18/.test(res), 'Results: Annex status line is full');

    // persistence: reload (the app writes to IndexedDB a moment after each change)
    await page.waitForTimeout(1500);
    await page.reload();
    await page.getByRole('heading', { name: 'Perfume Compliance Assistant' }).waitFor();
    await page.getByRole('tab', { name: '1 Formula' }).click();
    await page.waitForFunction(() => /Lines\s*\n?\s*51/.test(document.querySelector('main').innerText), null, { timeout: 8000 }).catch(() => {});
    log(/Lines\s*51/.test(await page.locator('main').innerText()), 'IndexedDB: the formula survives a page reload');

    // persistence: full browser restart with the same profile
    await ctx.close();
    ctx = await launch(channel, dir, dl);
    page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    await page.goto(target);
    await page.getByRole('heading', { name: 'Perfume Compliance Assistant' }).waitFor();
    await page.waitForFunction(() => /Lines\s*\n?\s*51/.test(document.querySelector('main').innerText), null, { timeout: 8000 }).catch(() => {});
    log(/Lines\s*51/.test(await page.locator('main').innerText()), 'IndexedDB: the formula survives closing and reopening the browser');

    // export
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export project' }).click()]);
    const exported = join(dl, download.suggestedFilename());
    await download.saveAs(exported);
    const json = JSON.parse(readFileSync(exported, 'utf8'));
    log(json.format === 'perfume-compliance-project' && json.project.formulaText.split('\n').length >= 51, `export writes ${download.suggestedFilename()} with the formula (${json.project.formulaText.split('\n').length} lines)`);

    // data disappears, then import restores it
    await page.evaluate(() => { localStorage.clear(); return new Promise((res) => { const r = indexedDB.deleteDatabase('perfume-compliance'); r.onsuccess = r.onerror = r.onblocked = () => res(); }); }); // what "clear browsing data" does
    await page.reload();
    await page.getByRole('heading', { name: 'Perfume Compliance Assistant' }).waitFor();
    await page.waitForTimeout(800);
    log(!/Lines\s*51/.test(await page.locator('main').innerText()), 'after clearing browser storage the app starts empty');
    await page.locator('header input[type=file]').setInputFiles(exported);
    await page.waitForFunction(() => /Lines\s*\n?\s*51/.test(document.querySelector('main').innerText), null, { timeout: 8000 }).catch(() => {});
    log(/Lines\s*51/.test(await page.locator('main').innerText()), 'import restores the project from the exported file');
    await page.getByRole('tab', { name: '3 Results' }).click();
    log(/Isoeugenol 0\.0604 %/.test(await page.locator('main').innerText()), 'restored project gives the same results');

    // the storage reminder logic is visible after an edit
    await page.getByRole('tab', { name: '1 Formula' }).click();
    await page.locator('textarea[aria-label="Formula table"]').fill((await page.locator('textarea[aria-label="Formula table"]').inputValue()).replace('Geraniol,1,0.02', 'Geraniol,1,0.021'));
    await page.waitForTimeout(500);
    log((await page.locator('body').innerText()).includes('not saved to a file'), 'after an edit the page says there are changes not saved to a file');

    // the reminder escalates to a banner after 5 minutes of changes that exist only in the browser (fake clock on a fresh page)
    try {
      const p3 = await ctx.newPage();
      await p3.clock.install();
      await p3.goto(target);
      await p3.getByRole('heading', { name: 'Perfume Compliance Assistant' }).waitFor();
      await p3.waitForTimeout(500);
      const ta3 = p3.locator('textarea[aria-label="Formula table"]');
      await ta3.fill((await ta3.inputValue()).replace('Geraniol,1,0.021', 'Geraniol,1,0.0215'));
      await p3.waitForTimeout(300);
      const early = (await p3.locator('body').innerText()).includes('Back up your work');
      await p3.clock.fastForward('06:00');
      await p3.waitForTimeout(500);
      const late = (await p3.locator('body').innerText()).includes('Back up your work');
      log(!early && late, `export reminder banner: not right after the edit (${!early}), shown 6 minutes later (${late})`);
      await p3.close();
    } catch (e) { log(false, `reminder check could not run: ${String(e.message).slice(0, 120)}`); }

    // an edit made just before the tab is closed or reloaded must still be saved
    await page.locator('textarea[aria-label="Formula table"]').fill((await page.locator('textarea[aria-label="Formula table"]').inputValue()).replace('Geraniol,1,0.021', 'Geraniol,1,0.022'));
    await page.reload();
    await page.getByRole('heading', { name: 'Perfume Compliance Assistant' }).waitFor();
    await page.waitForTimeout(800);
    log((await page.locator('textarea[aria-label="Formula table"]').inputValue()).includes('Geraniol,1,0.022'), 'an edit followed at once by a reload is still saved');

    // a copy of the file in another folder (file:// only)
    if (!urlArg) {
      const other = join(mkdtempSync(join(tmpdir(), 'pc-copy-')), 'Copy.html');
      copyFileSync(file, other);
      const p2 = await ctx.newPage();
      await p2.goto(pathToFileURL(other).href);
      await p2.getByRole('heading', { name: 'Perfume Compliance Assistant' }).waitFor();
      await p2.waitForTimeout(1200);
      const shared = /Lines\s*51/.test(await p2.locator('main').innerText());
      console.log(`INFO  a copy of the file in another folder ${shared ? 'sees the same saved project (storage is shared across file:// pages in this browser)' : 'does NOT see the saved project (storage is per file location)'}`);
    }
  } catch (e) {
    log(false, `exception: ${e.message.split('\n')[0]}`);
  } finally {
    const real = errors.filter((e) => !/favicon/.test(e));
    log(real.length === 0, real.length ? `browser errors: ${real.slice(0, 3).join(' | ')}` : 'no console errors or failed requests');
    await ctx.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
}

for (const c of channels) await run(c);
console.log(failures ? `\n${failures} check(s) FAILED` : '\nall checks passed');
process.exit(failures ? 1 : 0);
