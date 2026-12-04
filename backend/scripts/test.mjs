// Runs Vitest, then makes LCOV paths relative to the repository root.
// Vitest writes them relative to backend/, so ../shared/*.ts (code shared with the
// frontend) could not be matched by SonarCloud, which reads from the repository root.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(backendDir, '..');
const vitest = resolve(backendDir, 'node_modules', 'vitest', 'vitest.mjs');

const args = process.argv.slice(2);
const run = spawnSync(process.execPath, [vitest, 'run', ...args], { cwd: backendDir, stdio: 'inherit' });
// Only a coverage run writes a fresh report; an older one is already rewritten.
const withCoverage = args.some((arg) => arg === '--coverage' || arg.startsWith('--coverage.enabled'));

/** Reads the report, or null when this run wrote none. */
function readReport(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

const lcov = resolve(backendDir, 'coverage', 'lcov.info');
const report = withCoverage ? readReport(lcov) : null;
if (report !== null) {
  const fixed = report.replace(/^SF:(.+)$/gm, (_line, file) =>
    `SF:${relative(repoRoot, resolve(backendDir, file.trim())).split(sep).join('/')}`,
  );
  writeFileSync(lcov, fixed);
}
process.exit(run.status ?? 1);
