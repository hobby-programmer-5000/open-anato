import { build } from 'esbuild';
import { readdirSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const testsDir = join(rootDir, 'tests');
const outDir = join(rootDir, '.tmp-test-dist');

if (!existsSync(testsDir)) {
  console.error(`[open-anato test] No tests directory found at ${testsDir}`);
  process.exit(1);
}

const filterArg = process.argv[2];
const testFiles = readdirSync(testsDir)
  .filter((name) => name.endsWith('.test.ts'))
  .filter((name) => (!filterArg ? true : name.includes(filterArg)))
  .sort()
  .map((name) => join(testsDir, name));

if (testFiles.length === 0) {
  console.error('[open-anato test] No matching *.test.ts files found.');
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

let exitCode = 0;
try {
  const builtFiles = [];
  for (const entry of testFiles) {
    const base = entry.split(/[\\/]/).pop().replace(/\.ts$/, '.mjs');
    const outfile = join(outDir, base);
    await build({
      entryPoints: [entry],
      outfile,
      bundle: true,
      platform: 'node',
      format: 'esm',
      target: 'node22',
      external: ['three', 'three-mesh-bvh'],
      sourcemap: 'inline',
      logLevel: 'silent',
    });
    builtFiles.push(outfile);
  }

  const result = spawnSync(process.execPath, ['--test', ...builtFiles], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  exitCode = result.status ?? 1;
} finally {
  rmSync(outDir, { recursive: true, force: true });
}

process.exit(exitCode);
