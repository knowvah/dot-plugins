// SPDX-License-Identifier: MIT
// esbuild writes the code and tsc writes the declarations. Packages stay external:
// the host bundles them, so no dot-engine code (EPL-2.0) ends up in this MIT package.
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = fileURLToPath(new URL('.', import.meta.url));

rmSync(new URL('dist', import.meta.url), { recursive: true, force: true });
await esbuild.build({
  absWorkingDir: root,
  entryPoints: { index: 'src/index.ts', element: 'src/element.ts', 'data/worker': 'src/data/worker.ts' },
  outdir: 'dist',
  bundle: true,
  packages: 'external',
  // The element loads the viewer only when it is needed, so the viewer stays a file of its own.
  external: ['./index.js'],
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  logLevel: 'info',
});
execFileSync('tsc', ['-p', 'tsconfig.build.json'], { cwd: root, stdio: 'inherit' });
