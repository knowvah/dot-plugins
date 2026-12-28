// SPDX-License-Identifier: MIT
// Builds the test page as one HTML document, the way a VS Code webview needs it.
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));

/** @param {string} entry @param {Record<string, string>} [define] */
async function bundle(entry, define = {}) {
  const result = await esbuild.build({
    absWorkingDir: root,
    entryPoints: [entry],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    target: 'es2022',
    logLevel: 'warning',
    define,
  });
  return /** @type {import('esbuild').OutputFile} */ (result.outputFiles[0]).text;
}

/** One script: the page with the bundled worker inside it as text. */
export async function buildScript() {
  const worker = await bundle('src/data/worker.ts');
  return bundle('test-page/main.ts', { WORKER_CODE: JSON.stringify(worker) });
}

/**
 * The policy in docs/dot-explorer/design.md, "VS Code webview".
 * @param {string} nonce
 */
export const contentPolicy = (nonce) =>
  `default-src 'none'; script-src 'nonce-${nonce}'; worker-src blob:; img-src blob:; style-src 'nonce-${nonce}'`;

/**
 * The page with a new nonce.
 * @param {string} script
 */
export async function pageHtml(script) {
  const nonce = randomBytes(16).toString('base64');
  /** @type {Record<string, string>} */
  const values = {
    POLICY: contentPolicy(nonce),
    NONCE: nonce,
    // A literal "</script" inside the bundle would end the element early.
    SCRIPT: script.replaceAll(/<\/(script)/gi, '<\\/$1'),
  };
  const template = await readFile(new URL('index.html', import.meta.url), 'utf8');
  return template.replaceAll(/\{\{(\w+)\}\}/g, (_, key) => /** @type {string} */ (values[key]));
}
