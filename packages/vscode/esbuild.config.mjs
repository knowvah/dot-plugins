// SPDX-License-Identifier: MIT
// Builds the extension host as CJS files, and the explorer's page as one script. `vscode` is provided by
// the runtime and must stay external; everything else (@knowvah/dot-core, @knowvah/dot-engine,
// @knowvah/dot-explorer, @knowvah/dot-language) is inlined so the .vsix ships with no node_modules.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { bundledPackages, formatNotices } from './build/notices.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const NOTICE_SEPARATOR = '='.repeat(80);
const GRAPHVIZ_SOURCE = 'https://gitlab.com/graphviz/graphviz';

/**
 * The notice for the attribute table inside @knowvah/dot-language. The package is MIT; its table is data taken
 * from two EPL-2.0 projects and keeps that license. The commit and the tag are the ones the table names.
 */
function tableNotice() {
  const file = new URL('../language/data/dot-table.json', import.meta.url);
  const { license, source } = JSON.parse(readFileSync(file, 'utf8'));
  const engine = `https://github.com/${source.engineRepo}`;
  return [
    NOTICE_SEPARATOR,
    `DOT attribute table (${license})`,
    '',
    'This extension includes a table of the attributes, values and color names of the DOT language. ' +
      `It is data taken from the feature catalogue of @knowvah/dot-engine (${engine}, commit ${source.engineCommit}) ` +
      `and from the color names of Graphviz (${GRAPHVIZ_SOURCE}, tag ${source.graphvizTag}). ` +
      'Both are licensed under the Eclipse Public License 2.0, and the table keeps that license. ' +
      'The full text of the license is above, under @knowvah/dot-engine.',
    '',
  ].join('\n');
}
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
  writeFileSync(new URL('THIRD_PARTY_NOTICES.txt', import.meta.url), `${notices}\n${tableNotice()}`);
}
