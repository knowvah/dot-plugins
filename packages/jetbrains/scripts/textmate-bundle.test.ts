import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { textMateBundle, writeTextMateBundle } from './textmate-bundle.mjs';

const VSCODE = fileURLToPath(new URL('../../vscode/', import.meta.url));
const GRAMMAR_FILE = 'syntaxes/dot.tmLanguage.json';
const CONFIGURATION_FILE = 'language-configuration.json';

const MANIFEST = {
  name: 'dot-vscode',
  version: '9.9.9',
  contributes: {
    commands: [{ command: 'dot.showPreview' }],
    languages: [{ id: 'dot', aliases: ['Graphviz (DOT)'], extensions: ['.dot', '.gv'], configuration: './language-configuration.json' }],
    grammars: [{ language: 'dot', scopeName: 'source.dot', path: './syntaxes/dot.tmLanguage.json' }],
  },
};

const bytes = (text: string) => new TextEncoder().encode(text);

describe('textMateBundle', () => {
  it('declares the language and its grammar as the VS Code extension does, and nothing else from it', () => {
    const files = textMateBundle({ manifest: MANIFEST, read: () => bytes('') });

    expect(JSON.parse(new TextDecoder().decode(files['package.json']))).toEqual({
      name: 'dot',
      contributes: { languages: MANIFEST.contributes.languages, grammars: MANIFEST.contributes.grammars },
    });
  });

  it('carries the files the manifest points to, byte for byte, at the same paths', () => {
    const sources: Record<string, Uint8Array> = {
      './syntaxes/dot.tmLanguage.json': bytes('{"scopeName":"source.dot"}\r\n'),
      './language-configuration.json': bytes('{ "comments": {} }\n'),
    };
    const files = textMateBundle({ manifest: MANIFEST, read: (path) => sources[path]! });

    expect(Object.keys(files).sort()).toEqual([CONFIGURATION_FILE, 'package.json', GRAMMAR_FILE]);
    expect(files[GRAMMAR_FILE]).toBe(sources['./syntaxes/dot.tmLanguage.json']);
    expect(files[CONFIGURATION_FILE]).toBe(sources['./language-configuration.json']);
  });

  it('refuses a path that leaves the bundle', () => {
    const manifest = { contributes: { languages: [], grammars: [{ language: 'dot', scopeName: 'source.dot', path: '../outside.json' }] } };

    expect(() => textMateBundle({ manifest, read: () => bytes('') })).toThrow('../outside.json');
  });
});

describe('writeTextMateBundle', () => {
  let out: string | undefined;
  afterEach(() => out && rmSync(out, { recursive: true }));

  it('writes the real extension\'s language as a bundle folder', () => {
    out = mkdtempSync(join(tmpdir(), 'dot-textmate-'));

    writeTextMateBundle(VSCODE, out);

    const { contributes } = JSON.parse(readFileSync(join(out, 'package.json'), 'utf8'));
    expect(contributes.languages).toEqual([expect.objectContaining({ id: 'dot', extensions: ['.dot', '.gv'], configuration: `./${CONFIGURATION_FILE}` })]);
    expect(contributes.grammars).toEqual([{ language: 'dot', scopeName: 'source.dot', path: `./${GRAMMAR_FILE}` }]);
    expect(readFileSync(join(out, GRAMMAR_FILE)).equals(readFileSync(join(VSCODE, GRAMMAR_FILE)))).toBe(true);
    expect(readFileSync(join(out, CONFIGURATION_FILE)).equals(readFileSync(join(VSCODE, CONFIGURATION_FILE)))).toBe(true);
  });
});
