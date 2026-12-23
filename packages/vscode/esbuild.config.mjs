// SPDX-License-Identifier: MIT
// Builds the extension host as CJS files, and the explorer's page as one script. `vscode` is provided by
// the runtime and must stay external; everything else (@knowvah/dot-core, @knowvah/dot-engine,
// @knowvah/dot-explorer) is inlined so the .vsix ships with no node_modules.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { bundledPackages, formatNotices } from './build/notices.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const hostOptions = {
  absWorkingDir: root,
  metafile: true,
  // extension.ts → the host; render-worker.ts → the terminable render thread; layout-process.ts → the
  // explorer's layouts.
  entryPoints: {
    extension: 'src/extension.ts',
    'render-worker': 'src/render-worker.ts',
    'layout-process': 'src/layout-process.ts',
  },
  outdir: 'dist',
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  external: ['vscode'],
  sourcemap: true,
  minify: !watch,
  logLevel: 'info',
  // dot-core's `import.meta.url` lives only in its child-process timeout helper,
  // which this extension never invokes (no `timeout` is configured). Silence the
  // benign "import.meta in CJS" warning for that dead path.
  logOverride: { 'empty-import-meta': 'silent' },
};

/** @type {import('esbuild').BuildOptions} */
const browserOptions = {
  absWorkingDir: root,
  metafile: true,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: !watch,
  logLevel: 'info',
};

/** The explorer's data worker. Not written to disk: the page carries it as text. */
const worker = await esbuild.build({
  ...browserOptions,
  entryPoints: { 'explorer-worker': '@knowvah/dot-explorer/worker' },
  outdir: 'dist',
  write: false,
  logLevel: 'warning',
});

/** @type {import('esbuild').BuildOptions} */
const webviewOptions = {
  ...browserOptions,
  entryPoints: { explorer: 'src/webview/main.ts' },
  outdir: 'dist',
  define: { WORKER_CODE: JSON.stringify(worker.outputFiles[0].text) },
};

if (watch) {
  for (const options of [hostOptions, webviewOptions]) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
  }
  console.log('[dot-vscode] watching…');
} else {
  const [host, webview] = await Promise.all([esbuild.build(hostOptions), esbuild.build(webviewOptions)]);
  const outputs = { ...host.metafile.outputs, ...webview.metafile.outputs, ...worker.metafile.outputs };
  const notices = formatNotices(bundledPackages({ outputs }, root));
  writeFileSync(new URL('THIRD_PARTY_NOTICES.txt', import.meta.url), notices);
}
