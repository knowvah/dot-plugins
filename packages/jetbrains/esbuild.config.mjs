// SPDX-License-Identifier: MIT
// Builds what the plugin needs from the JavaScript side into build/generated, which Gradle packages:
//   web/web/*.js                   the scripts for the plugin's pages (resources in the jar)
//   web/THIRD_PARTY_NOTICES.txt    the licenses of what those scripts bundle, and the notice of the attribute
//                                  table that the Kotlin side reads (a resource in the jar)
// Nothing here is committed: Gradle's `webBundle` task runs this build.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { bundledPackages, formatNotices } from '../vscode/build/notices.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scripts are served from `/web/` and read from the classpath under `web/`. */
const PAGES_DIR = 'build/generated/web/web';
export const NOTICES_FILE = 'build/generated/web/THIRD_PARTY_NOTICES.txt';
const NOTICE_SEPARATOR = '='.repeat(80);
const GRAPHVIZ_SOURCE = 'https://gitlab.com/graphviz/graphviz';

/**
 * The notice for the attribute table, which Gradle puts into the jar from `packages/language/data`. The table is
 * data taken from two EPL-2.0 projects and keeps that license. The commit and the tag are the ones the table
 * names. The same text as in the VS Code extension's notices, but for the word "plugin".
 */
function tableNotice() {
  const file = new URL('../language/data/dot-table.json', import.meta.url);
  const { license, source } = JSON.parse(readFileSync(file, 'utf8'));
  const engine = `https://github.com/${source.engineRepo}`;
  return [
    NOTICE_SEPARATOR,
    `DOT attribute table (${license})`,
    '',
    'This plugin includes a table of the attributes, values and color names of the DOT language. ' +
      `It is data taken from the feature catalogue of @knowvah/dot-engine (${engine}, commit ${source.engineCommit}) ` +
      `and from the color names of Graphviz (${GRAPHVIZ_SOURCE}, tag ${source.graphvizTag}). ` +
      'Both are licensed under the Eclipse Public License 2.0, and the table keeps that license. ' +
      'The full text of the license is above, under @knowvah/dot-engine.',
    '',
  ].join('\n');
}

/**
 * `@knowvah/dot-core`'s main entry imports these for rendering in a child process, which a page never does.
 * @type {import('esbuild').Plugin}
 */
const withoutNodeModules = {
  name: 'without-node-modules',
  setup(build) {
    // The built entry names them without `node:`.
    const named = /^(?:node:)?(child_process|module|url)$/;
    build.onResolve({ filter: named }, ({ path }) => ({ path: path.replace(named, '$1'), namespace: 'node-only' }));
    build.onLoad({ filter: /.*/, namespace: 'node-only' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
  },
};

/** @satisfies {import('esbuild').BuildOptions} */
export const browserOptions = {
  absWorkingDir: here,
  metafile: true,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  logLevel: 'info',
  // dot-core's `import.meta.url` is in the same child-process path. Without this, each build warns that it is empty.
  logOverride: { 'empty-import-meta': 'silent' },
  plugins: [withoutNodeModules],
};

/** @typedef {import('../vscode/build/notices.ts').BundleInfo['outputs']} Outputs what went into each output */

/**
 * A worker's script as text. A page carries its workers as text and starts them from `blob:` URLs, the only
 * kind its content policy allows.
 * @param {string} entry
 * @returns {Promise<{ text: string, outputs: Outputs }>}
 */
async function workerText(entry) {
  const { outputFiles, metafile } = await esbuild.build({
    ...browserOptions,
    entryPoints: [entry],
    outdir: PAGES_DIR,
    write: false,
    logLevel: 'warning',
  });
  return { text: outputFiles[0].text, outputs: metafile.outputs };
}

/** @returns {Promise<Outputs[]>} */
async function previewPage() {
  const worker = await workerText('src/web/preview/render-worker.ts');
  const page = await esbuild.build({
    ...browserOptions,
    entryPoints: { preview: 'src/web/preview/main.ts' },
    outdir: PAGES_DIR,
    define: { WORKER_CODE: JSON.stringify(worker.text) },
  });
  // Kotlin puts the styles into the page it makes, under the page's nonce.
  copyFileSync(join(here, 'src/web/preview/preview.css'), join(here, PAGES_DIR, 'preview.css'));
  return [worker.outputs, page.metafile.outputs];
}

/**
 * The script and the styles that the IDE's Markdown preview loads. No worker: it draws on the preview's own thread.
 * @returns {Promise<Outputs[]>}
 */
async function markdownScript() {
  const script = await esbuild.build({
    ...browserOptions,
    entryPoints: { markdown: 'src/web/markdown/main.ts' },
    outdir: PAGES_DIR,
  });
  copyFileSync(join(here, 'src/web/markdown/dot-markdown.css'), join(here, PAGES_DIR, 'dot-markdown.css'));
  return [script.metafile.outputs];
}

/**
 * The explorer's page, with its two workers inside as text: the viewer's data worker, and the layout worker.
 * @returns {Promise<Outputs[]>}
 */
async function explorerPage() {
  const data = await workerText('@knowvah/dot-explorer/worker');
  const layout = await workerText('src/web/explorer/layout-worker.ts');
  const page = await esbuild.build({
    ...browserOptions,
    entryPoints: { explorer: 'src/web/explorer/main.ts' },
    outdir: PAGES_DIR,
    define: { DATA_WORKER_CODE: JSON.stringify(data.text), LAYOUT_WORKER_CODE: JSON.stringify(layout.text) },
  });
  copyFileSync(join(here, 'src/web/explorer/explorer.css'), join(here, PAGES_DIR, 'explorer.css'));
  return [data.outputs, layout.outputs, page.metafile.outputs];
}

/**
 * Builds every page script. Answers what went into each output, as esbuild's metafile lists it.
 * @returns {Promise<Outputs>}
 */
async function bundlePages() {
  const outputs = [...(await previewPage()), ...(await markdownScript()), ...(await explorerPage())];
  return Object.assign({}, ...outputs);
}

/**
 * Builds the pages, then writes the notices for what they bundle and for the attribute table. Fails on a license
 * nobody has checked.
 * @param {{ root?: string, bundle?: typeof bundlePages }} [options] replaced in tests
 */
export async function buildWeb({ root = here, bundle = bundlePages } = {}) {
  const outputs = await bundle();
  const notices = formatNotices(bundledPackages({ outputs }, root));
  const file = join(root, NOTICES_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${notices}\n${tableNotice()}`);
}

if (import.meta.main) await buildWeb();
