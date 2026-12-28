import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const IMPORT = /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g;

/** Which files may load a package. Type-only imports are erased, but follow the same rule. */
const RULES = [
  { name: 'vscode', pattern: /^vscode$/, allowed: [] },
  { name: 'dot-engine', pattern: /^@knowvah\/dot-engine/, allowed: ['data/backdrop.ts', 'data/columns.ts', 'data/extract.ts', 'data/geometry.ts', 'data/handle-file.ts', 'data/images.ts'] },
  { name: 'deck.gl', pattern: /^@(deck|luma|loaders)\.gl\//, allowed: ['render/curve-layer.ts', 'render/deck.ts', 'render/node-layer.ts'] },
];

const importsOf = (source: string) => [...source.matchAll(IMPORT)].map((match) => match[1]!);

function violations(file: string, source: string): string[] {
  return RULES.filter(({ allowed }) => !(allowed as string[]).includes(file)).flatMap(({ name, pattern }) =>
    importsOf(source).filter((path) => pattern.test(path)).map(() => `${file} imports ${name}`),
  );
}

it.each([
  "import * as vscode from 'vscode';",
  "import 'vscode';",
  "const api = await import('vscode');",
  'export { window } from "vscode";',
  "import {\n  window,\n} from 'vscode';",
])('catches %j', (source) => {
  expect(violations('view/explorer.ts', source)).toEqual(['view/explorer.ts imports vscode']);
});

it('keeps the engine out of the page and deck.gl out of everything but its own file', () => {
  expect(violations('index.ts', "import { parse } from '@knowvah/dot-engine';")).toEqual([
    'index.ts imports dot-engine',
  ]);
  expect(violations('view/explorer.ts', "import { Deck } from '@deck.gl/core';")).toEqual([
    'view/explorer.ts imports deck.gl',
  ]);
  expect(violations('render/deck.ts', "import { Deck } from '@deck.gl/core';")).toEqual([]);
});

it('finds no violations in the source', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.ts'));
  expect(files).toContain('index.ts');
  expect(files.flatMap((file) => violations(file, readFileSync(join(SRC, file), 'utf8')))).toEqual([]);
});

it('installs one copy of luma.gl, because two copies draw nothing', () => {
  const here = createRequire(import.meta.url);
  const lumaFrom = (pkg: string) => realpathSync(createRequire(here.resolve(pkg)).resolve('@luma.gl/core'));
  const own = realpathSync(here.resolve('@luma.gl/core'));
  expect(['@deck.gl/core', '@luma.gl/engine'].map(lumaFrom)).toEqual([own, own]);
});
