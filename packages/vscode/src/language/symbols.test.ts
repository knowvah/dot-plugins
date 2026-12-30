import * as language from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type DocumentSymbol, type FakeDocument, fakeContext, type Position, resetEditor } from '../../test/helpers/fake-vscode.js';
import { MAX_LANGUAGE_BYTES } from './limits.js';
import { registerLanguageFeatures } from './register.js';
import { toSymbols } from './symbols.js';

vi.mock('vscode', async () => (await import('../../test/helpers/fake-vscode.js')).vscode);
vi.mock('@knowvah/dot-language', { spy: true });

/** `vscode.SymbolKind`, as the real one numbers it. */
const KIND = { Module: 1, Namespace: 2, Variable: 12 };
const CLUSTERS = 'digraph G { subgraph cluster_a { x } z }';

type Provider = { provideDocumentSymbols(document: FakeDocument): DocumentSymbol[] };

let editor: ReturnType<typeof resetEditor>;

const symbolsOf = (text: string): DocumentSymbol[] =>
  editor.provider<Provider>('symbols').provideDocumentSymbols(editor.open('/graphs/a.gv', text));

/** Symbols as indented lines of `name kind [the text of the selection] [the text of the whole]`. */
function lines(text: string, symbols: DocumentSymbol[], depth = 0): string[] {
  const document = editor.documents[editor.documents.length - 1] as FakeDocument;
  const cut = ({ start, end }: DocumentSymbol['range']) =>
    text.slice(document.offsetAt(start as Position), document.offsetAt(end as Position));
  return symbols.flatMap(({ name, kind, range, selectionRange, children }) => [
    `${'  '.repeat(depth)}${name} ${kind} [${cut(selectionRange)}] [${cut(range)}]`,
    ...lines(text, children, depth + 1),
  ]);
}

beforeEach(() => {
  editor = resetEditor();
  registerLanguageFeatures(fakeContext() as unknown as vscode.ExtensionContext);
});
afterEach(() => {
  vi.mocked(language.outline).mockReset();
});

describe('toSymbols', () => {
  const entry = (kind: language.OutlineKind, name: string, children: language.OutlineEntry[] = []) => ({
    kind,
    name,
    start: 3,
    end: 5,
    rangeStart: 1,
    rangeEnd: 9,
    children,
  });

  it('gives each kind of entry its kind of symbol, with the name as the selection', () => {
    const entries = [entry('graph', 'G', [entry('cluster', 'c'), entry('subgraph', 's'), entry('node', 'n')])];
    const leaf = { whole: [1, 9], selection: [3, 5], children: [] };
    expect(toSymbols(entries)).toEqual([
      {
        name: 'G',
        kind: 'Module',
        whole: [1, 9],
        selection: [3, 5],
        children: [
          { name: 'c', kind: 'Namespace', ...leaf },
          { name: 's', kind: 'Namespace', ...leaf },
          { name: 'n', kind: 'Variable', ...leaf },
        ],
      },
    ]);
    expect(toSymbols([])).toEqual([]);
  });

  it('lists an empty name as two quotes', () => {
    expect(toSymbols([entry('node', '')]).map(({ name }) => name)).toEqual(['""']);
  });
});

describe('document symbols', () => {
  it('lists the graph with its cluster and nodes under it', () => {
    const symbols = symbolsOf(CLUSTERS);
    expect(symbols.map(({ name, kind }) => [name, kind])).toEqual([['G', KIND.Module]]);
    const [graph] = symbols as [DocumentSymbol];
    expect(graph.children.map(({ name, kind }) => [name, kind])).toEqual([
      ['cluster_a', KIND.Namespace],
      ['z', KIND.Variable],
    ]);
    expect(graph.children[0]?.children.map(({ name, kind }) => [name, kind])).toEqual([['x', KIND.Variable]]);
  });

  it('selects the name of each symbol, inside the range of the whole of it', () => {
    expect(lines(CLUSTERS, symbolsOf(CLUSTERS))).toEqual([
      `G ${KIND.Module} [G] [${CLUSTERS}]`,
      `  cluster_a ${KIND.Namespace} [cluster_a] [subgraph cluster_a { x }]`,
      `    x ${KIND.Variable} [x] [x]`,
      `  z ${KIND.Variable} [z] [z]`,
    ]);
  });

  it('gives positions on the right lines, and names a subgraph without a name', () => {
    const text = 'digraph {\n  subgraph {\n    "my node"\n  }\n  "" -> s\n}';
    const symbols = symbolsOf(text);
    expect(lines(text, symbols)).toEqual([
      `digraph ${KIND.Module} [digraph] [${text}]`,
      `  subgraph ${KIND.Namespace} [subgraph] [subgraph {\n    "my node"\n  }]`,
      `    my node ${KIND.Variable} ["my node"] ["my node"]`,
      `  "" ${KIND.Variable} [""] [""]`,
      `  s ${KIND.Variable} [s] [s]`,
    ]);
    expect(symbols[0]?.children[0]?.range).toEqual({ start: { line: 1, character: 2 }, end: { line: 3, character: 3 } });
  });

  it('lists nothing for a text without a graph, or over the limit', () => {
    expect(symbolsOf('// nothing yet')).toEqual([]);
    vi.mocked(language.outline).mockClear();
    expect(symbolsOf(`${CLUSTERS}${' '.repeat(MAX_LANGUAGE_BYTES)}`)).toEqual([]);
    expect(language.outline).not.toHaveBeenCalled();
  });

  it('lists nothing and logs once when the package throws', () => {
    const failure = new Error('broken');
    vi.mocked(language.outline).mockImplementation(() => {
      throw failure;
    });
    expect(symbolsOf(CLUSTERS)).toEqual([]);
    expect(symbolsOf(CLUSTERS)).toEqual([]);
    expect(editor.logged).toEqual([['DOT outline failed; it shows nothing until the next change.', failure]]);
  });
});
