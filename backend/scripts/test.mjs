// Runs Vitest, then makes LCOV paths relative to the repository root.
// Vitest writes them relative to backend/, so ../shared/*.ts (code shared with the
// frontend) could not be matched by SonarCloud, which reads from the repository root.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(backendDir, '..');
const vitest = resolve(backendDir, 'node_modules', 'vitest', 'vitest.mjs');

const run = spawnSync(process.execPath, [vitest, 'run', ...process.argv.slice(2)], { cwd: backendDir, stdio: 'inherit' });

const lcov = resolve(backendDir, 'coverage', 'lcov.info');
if (existsSync(lcov)) {
  const fixed = readFileSync(lcov, 'utf8').replace(/^SF:(.+)$/gm, (_line, file) =>
    `SF:${relative(repoRoot, resolve(backendDir, file.trim())).split(sep).join('/')}`,
  );
  writeFileSync(lcov, fixed);
}
process.exit(run.status ?? 1);
