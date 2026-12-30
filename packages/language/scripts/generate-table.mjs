#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Writes data/dot-table.json from dot-engine's catalogue, the list of its translated docs pages, and Graphviz's
// colour files.
//
//   node scripts/generate-table.mjs [dot-engine commit] [Graphviz tag]
//
// Without arguments it uses the pinned commit and tag, and then gives the committed file again. The table is
// built in full before anything is written, so a failed run leaves the old file as it was.
import { writeFileSync } from 'node:fs';
import { buildTable, CATALOGUE_KINDS, tableText } from './build-table.mjs';

const ENGINE_REPO = 'knowvah/dot-engine';
const PINNED_ENGINE_COMMIT = 'beb7044388d455d285adccb488e405587b5ea467';
const PINNED_GRAPHVIZ_TAG = '16.1.3';
const FETCH_TIMEOUT_MS = 30_000;
const OUTPUT = new URL('../data/dot-table.json', import.meta.url);

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}

/** The path of every file in the repository at `commit`, in one request. */
async function repositoryPaths(commit) {
  const url = `https://api.github.com/repos/${ENGINE_REPO}/git/trees/${commit}?recursive=1`;
  const listing = JSON.parse(await fetchText(url));
  if (listing.truncated) {
    throw new Error(`The file list of ${ENGINE_REPO}@${commit} is cut short; the translated docs cannot be found.`);
  }
  return listing.tree.map((file) => file.path);
}

async function main([engineCommit = PINNED_ENGINE_COMMIT, graphvizTag = PINNED_GRAPHVIZ_TAG]) {
  const catalogueUrl = (kind) =>
    `https://raw.githubusercontent.com/${ENGINE_REPO}/${engineCommit}/docs-site/.vitepress/catalog/${kind}.json`;
  const colorUrl = (file) => `https://gitlab.com/graphviz/graphviz/-/raw/${graphvizTag}/lib/common/${file}`;
  const [x11Text, svgText, sitePaths, ...lists] = await Promise.all([
    fetchText(colorUrl('color_names')),
    fetchText(colorUrl('svgcolor_names')),
    repositoryPaths(engineCommit),
    ...CATALOGUE_KINDS.map(async (kind) => JSON.parse(await fetchText(catalogueUrl(kind)))),
  ]);
  const catalogue = Object.fromEntries(CATALOGUE_KINDS.map((kind, index) => [kind, lists[index]]));
  const source = { engineRepo: ENGINE_REPO, engineCommit, graphvizTag };
  const table = buildTable({ catalogue, x11Text, svgText, source, sitePaths });
  writeFileSync(OUTPUT, tableText(table));
  const languages = ['en', ...table.docsLocales].join(', ');
  console.log(`Wrote ${table.attributes.length} attributes from ${ENGINE_REPO}@${engineCommit}.`);
  console.log(`Colours from Graphviz ${graphvizTag}. Docs in: ${languages}.`);
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
