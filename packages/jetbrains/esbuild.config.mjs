// SPDX-License-Identifier: MIT
// Builds what the plugin needs from the JavaScript side into build/generated, which Gradle packages:
//   web/web/*.js                   the scripts for the plugin's pages (resources in the jar)
//   web/THIRD_PARTY_NOTICES.txt    the licenses of what those scripts bundle (a resource in the jar)
//   textmate/dot/                  the TextMate bundle (a folder beside the jar)
// Nothing here is committed: Gradle's `webBundle` task runs this build.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { bundledPackages, formatNotices } from '../vscode/build/notices.ts';
import { writeTextMateBundle } from './scripts/textmate-bundle.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scripts are served from `/web/` and read from the classpath under `web/`. */
const PAGES_DIR = 'build/generated/web/web';
export const NOTICES_FILE = 'build/generated/web/THIRD_PARTY_NOTICES.txt';
const TEXTMATE_DIR = 'build/generated/textmate/dot';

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

/**
 * A page with no code yet. The task that writes the page replaces its entry.
 * @param {string} name
 */
function placeholder(name) {
  return esbuild.build({
    ...browserOptions,
    stdin: { contents: `// ${name}: not written yet\n`, resolveDir: here, sourcefile: `${name}.placeholder.js` },
    outfile: `${PAGES_DIR}/${name}.js`,
  });
}

/**
 * Builds every page script. Answers what went into each output, as esbuild's metafile lists it.
 * @returns {Promise<import('../vscode/build/notices.ts').BundleInfo['outputs']>}
 */
async function bundlePages() {
  const builds = await Promise.all(['preview', 'explorer', 'markdown'].map(placeholder));
  return Object.assign({}, ...builds.map(({ metafile }) => metafile.outputs));
}

/**
 * Builds the pages, then writes the notices for what they bundle. Fails on a license nobody has checked.
 * @param {{ root?: string, bundle?: typeof bundlePages }} [options] replaced in tests
 */
export async function buildWeb({ root = here, bundle = bundlePages } = {}) {
  const outputs = await bundle();
  const notices = formatNotices(bundledPackages({ outputs }, root));
  const file = join(root, NOTICES_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, notices);
}

if (import.meta.main) {
  await buildWeb();
  writeTextMateBundle(join(here, '../vscode'), join(here, TEXTMATE_DIR));
}
