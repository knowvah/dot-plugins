// SPDX-License-Identifier: MIT
// Builds the TextMate bundle the IDE highlights DOT with, from the VS Code extension's own language files, so
// there is one grammar to keep. The IDE reads a bundle as a VS Code style folder: a package.json that
// declares languages and grammars, and the files it points to.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

/**
 * @typedef {{ configuration?: string, [key: string]: unknown }} Language
 * @typedef {{ path: string, [key: string]: unknown }} Grammar
 * @typedef {{ contributes: { languages: Language[], grammars: Grammar[] } }} Manifest
 */

/**
 * `./syntaxes/x.json` as `syntaxes/x.json`. Throws for a path that would land outside the bundle's folder.
 * @param {string} path as the manifest writes it
 */
function inBundle(path) {
  const clean = normalize(path).replaceAll('\\', '/');
  if (clean.startsWith('../') || clean.startsWith('/')) throw new Error(`${path} is outside the extension's folder`);
  return clean;
}

/**
 * The bundle's files by path. Pure: `read` supplies the bytes of a file the manifest points to.
 * @param {{ manifest: Manifest, read: (path: string) => Uint8Array }} source the VS Code extension
 * @returns {Record<string, Uint8Array>}
 */
export function textMateBundle({ manifest, read }) {
  const { languages, grammars } = manifest.contributes;
  const pointedTo = [...languages.flatMap(({ configuration }) => configuration ?? []), ...grammars.map(({ path }) => path)];
  const bundleManifest = { name: 'dot', contributes: { languages, grammars } };
  return {
    'package.json': new TextEncoder().encode(`${JSON.stringify(bundleManifest, null, 2)}\n`),
    ...Object.fromEntries(pointedTo.map((path) => [inBundle(path), read(path)])),
  };
}

/**
 * @param {string} vscodeDir the VS Code extension's folder
 * @param {string} outDir the bundle's folder
 */
export function writeTextMateBundle(vscodeDir, outDir) {
  const manifest = JSON.parse(readFileSync(join(vscodeDir, 'package.json'), 'utf8'));
  const files = textMateBundle({ manifest, read: (path) => readFileSync(join(vscodeDir, path)) });
  for (const [path, bytes] of Object.entries(files)) {
    const file = join(outDir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }
}
