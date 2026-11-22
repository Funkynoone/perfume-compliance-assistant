// Builds the single-file app and zips it with the launcher and the assessor README.
// Usage: npm run package   (needs `npm run data:build` to have been run once)
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

for (const f of ['ifra-51', 'allergens', 'eu-annexes', 'substances']) {
  if (!existsSync(`packages/datapacks/out/${f}.json`)) { console.error(`Missing data pack ${f}. Run: npm run data:build`); process.exit(1); }
}
execSync('npm run build -w @pc/web', { stdio: 'inherit' });

const stamp = new Date().toLocaleDateString('en-CA').replace(/-/g, '');
const dir = 'release/PerfumeCompliance';
rmSync('release', { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
copyFileSync('apps/web/dist/index.html', `${dir}/PerfumeCompliance.html`);
for (const f of ['Start.bat', 'serve.ps1', 'README.txt']) copyFileSync(`scripts/windows/${f}`, `${dir}/${f}`);
// document template settings and the assessor review session material
copyFileSync('config/doc-template.json', `${dir}/doc-template.json`);
mkdirSync(`${dir}/assessor-session`, { recursive: true });
for (const f of ['assessor-review-session.md', 'assessor-feedback-issues.csv']) copyFileSync(`docs/${f}`, `${dir}/assessor-session/${f}`);
const zip = `release/PerfumeCompliance-Windows-${stamp}.zip`;
execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${dir}' -DestinationPath '${zip}' -Force"`, { stdio: 'inherit' });
const sha = createHash('sha256').update(readFileSync(zip)).digest('hex');
console.log(`\n${zip}  ${(statSync(zip).size / 1e6).toFixed(2)} MB  sha256 ${sha}`);
console.log(`Contains: PerfumeCompliance.html (${(statSync(`${dir}/PerfumeCompliance.html`).size / 1e6).toFixed(2)} MB), Start.bat, serve.ps1, README.txt, doc-template.json, assessor-session/`);
