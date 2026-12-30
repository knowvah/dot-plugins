import * as language from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CompletionItem, type FakeDocument, fakeContext, type Position, resetEditor } from '../../test/helpers/fake-vscode.js';
import { COMPLETION_TRIGGERS, toCompletionItems } from './completion.js';
import { MAX_LANGUAGE_BYTES } from './limits.js';
import { registerLanguageFeatures } from './register.js';

vi.mock('vscode', async () => (await import('../../test/helpers/fake-vscode.js')).vscode);
vi.mock('@knowvah/dot-language', { spy: true });

/** `vscode.CompletionItemKind`, as the real one numbers it. */
const KIND = { Variable: 5, Property: 9, Keyword: 13, Color: 15, EnumMember: 19, Constant: 20 };
const CARET = '|';
const SHAPES = 63;
const X11_COLORS = 679;

type Provider = { provideCompletionItems(document: FakeDocument, position: Position): CompletionItem[] };

let editor: ReturnType<typeof resetEditor>;

/** The items at the `|` of `marked`, in a document that holds the rest. */
function itemsAt(marked: string): CompletionItem[] {
  const document = editor.open('/graphs/a.gv', marked.replace(CARET, ''));
  return editor.provider<Provider>('completion').provideCompletionItems(document, document.positionAt(marked.indexOf(CARET)));
}
const labels = (items: CompletionItem[], kind: number) => items.filter((item) => item.kind === kind).map(({ label }) => label);
const kinds = (items: CompletionItem[]) => [...new Set(items.map(({ kind }) => kind))];

beforeEach(() => {
  editor = resetEditor();
  registerLanguageFeatures(fakeContext() as unknown as vscode.ExtensionContext);
});
afterEach(() => {
  vi.mocked(language.completionsAt).mockReset();
});

describe('toCompletionItems', () => {
  it('gives each kind of the package its kind of the list', () => {
    const completions = language.COMPLETION_KINDS.map((kind) => ({ label: kind, kind }));
    expect(toCompletionItems(completions)).toEqual([
      { label: 'keyword', kind: 'Keyword' },
      { label: 'attribute', kind: 'Property' },
      { label: 'value', kind: 'EnumMember' },
      { label: 'node', kind: 'Variable' },
      { label: 'compass', kind: 'Constant' },
    ]);
    expect(toCompletionItems([])).toEqual([]);
  });

  it('shows values as colours, each with its colour, when all of them are colour names', () => {
    const colors = ['red', 'transparent', 'invis'].map((label) => ({ label, kind: 'value' as const }));
    expect(toCompletionItems(colors)).toEqual([
      { label: 'red', kind: 'Color', detail: '#ff0000' },
      { label: 'transparent', kind: 'Color', detail: '#fffffe00' },
      { label: 'invis', kind: 'Color', detail: '#fffffe00' },
    ]);
  });

  it('does not take a list for colours because one value is also a colour name, or a node is named like one', () => {
    const styles = ['invis', 'dashed'].map((label) => ({ label, kind: 'value' as const }));
    expect(toCompletionItems(styles).map(({ kind }) => kind)).toEqual(['EnumMember', 'EnumMember']);
    expect(toCompletionItems([{ label: 'red', kind: 'node' }])).toEqual([{ label: 'red', kind: 'Variable' }]);
  });
});

describe('completion', () => {
  it('opens after the characters that start a value, an attribute, a port or a node', () => {
    expect(COMPLETION_TRIGGERS).toEqual(['=', '[', ',', ':', '>', '-']);
    expect(editor.providers.get('completion')?.options).toEqual(['=', '[', ',', ':', '>', '-']);
  });

  it('offers the 63 shapes after shape=', () => {
    const items = itemsAt('digraph { a [shape=|] }');
    expect(items).toHaveLength(SHAPES);
    expect(kinds(items)).toEqual([KIND.EnumMember]);
    expect(labels(items, KIND.EnumMember)).toEqual(expect.arrayContaining(['box', 'ellipse', 'Mrecord']));
    expect(items.every(({ detail }) => detail === undefined)).toBe(true);
  });

  it('offers the colour names as colours, also inside quotes', () => {
    const items = itemsAt('digraph { a [color="re|"] }');
    expect(items).toHaveLength(X11_COLORS);
    expect(kinds(items)).toEqual([KIND.Color]);
    expect(items.find(({ label }) => label === 'red')?.detail).toBe('#ff0000');
  });

  it('offers the styles as values, though "invis" is a colour name too', () => {
    const items = itemsAt('digraph { a [style=|] }');
    expect(kinds(items)).toEqual([KIND.EnumMember]);
    expect(labels(items, KIND.EnumMember)).toContain('invis');
  });

  it('offers keywords, attributes and node names where a statement starts', () => {
    const items = itemsAt('digraph { "x y" -> b\n | }');
    expect(labels(items, KIND.Keyword)).toEqual(['node', 'edge', 'graph', 'subgraph']);
    expect(labels(items, KIND.Variable)).toEqual(['"x y"', 'b']);
    expect(labels(items, KIND.Property)).toEqual(expect.arrayContaining(['rankdir', 'label']));
    expect(kinds(items)).toEqual([KIND.Keyword, KIND.Property, KIND.Variable]);
  });

  it('offers the compass points after a colon, and the attributes of a node in its list', () => {
    expect(labels(itemsAt('digraph { a:| }'), KIND.Constant)).toEqual(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw', 'c', '_']);
    const inList = itemsAt('digraph {\n  a [shape=box,|]\n}');
    expect(kinds(inList)).toEqual([KIND.Property]);
    expect(labels(inList, KIND.Property)).toEqual(expect.arrayContaining(['shape', 'fillcolor']));
    expect(labels(inList, KIND.Property)).not.toContain('rankdir');
  });

  it('offers nothing in a comment', () => {
    expect(itemsAt('digraph { // a [shape=|\n }')).toEqual([]);
  });

  it('offers nothing in a document over the limit, without reading it', () => {
    const marked = `digraph { a [shape=|] }${' '.repeat(MAX_LANGUAGE_BYTES)}`;
    expect(itemsAt(marked)).toEqual([]);
    expect(language.completionsAt).not.toHaveBeenCalled();
  });

  it('offers nothing and logs once when the package throws', () => {
    const failure = new Error('broken');
    vi.mocked(language.completionsAt).mockImplementation(() => {
      throw failure;
    });
    expect(itemsAt('digraph { a [shape=|] }')).toEqual([]);
    expect(itemsAt('digraph { a [style=|] }')).toEqual([]);
    expect(editor.logged).toEqual([['DOT completion failed; it shows nothing until the next change.', failure]]);
  });
});
