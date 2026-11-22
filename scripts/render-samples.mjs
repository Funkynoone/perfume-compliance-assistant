// Renders the eight documents for the golden formula into docs/samples (Word and HTML).
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
const r = spawnSync('npm', ['-w', '@pc/web', 'exec', '--', 'vitest', 'run', 'src/renderSamples.test.ts'], {
  stdio: 'inherit', shell: true, env: { ...process.env, SAMPLES_OUT: resolve('docs/samples') },
});
process.exit(r.status ?? 1);
