import * as language from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type FakeDocument,
  fakeContext,
  type Position,
  type Range,
  resetEditor,
  type Uri,
  type WorkspaceEdit,
} from '../../test/helpers/fake-vscode.js';
import { MAX_LANGUAGE_BYTES } from './limits.js';
import { RENAME_MESSAGES, renameTarget } from './navigation.js';
import { registerLanguageFeatures } from './register.js';

vi.mock('vscode', async () => (await import('../../test/helpers/fake-vscode.js')).vscode);
vi.mock('@knowvah/dot-language', { spy: true });

const CARET = '|';
const NOT_A_NODE = 'Only a node can be renamed. Put the cursor on the name of a node.';
const TOO_LARGE = 'This file is too large for the DOT language features.';
const PADDING = ' '.repeat(MAX_LANGUAGE_BYTES);

type Asked = [document: FakeDocument, position: Position];
type Located = { uri: Uri; range: Range };
interface Provider {
  provideDefinition(...asked: Asked): Located | undefined;
  provideReferences(...asked: Asked): Located[];
  provideDocumentHighlights(...asked: Asked): { range: Range }[];
  prepareRename(...asked: Asked): { range: Range; placeholder: string };
  provideRenameEdits(...asked: [...Asked, newName: string]): WorkspaceEdit;
}

let editor: ReturnType<typeof resetEditor>;

/** A document holding `marked` without its `|`, and the position of the `|`. */
function at(marked: string): Asked {
  const document = editor.open('/graphs/a.gv', marked.replace(CARET, ''));
  return [document, document.positionAt(marked.indexOf(CARET))];
}
const provider = (feature: string) => editor.provider<Provider>(feature);
/** A range as `line:character-line:character`. */
function spot({ start, end }: Range): string {
  const [from, to] = [start as Position, end as Position];
  return `${from.line}:${from.character}-${to.line}:${to.character}`;
}
/** The text of `document` after `edit`. */
function applied(document: FakeDocument, edit: WorkspaceEdit): string {
  const edits = edit.replacements.map(({ range, text }) => ({
    start: document.offsetAt(range.start as Position),
    end: document.offsetAt(range.end as Position),
    text,
  }));
  return edits.reduceRight((result, { start, end, text }) => result.slice(0, start) + text + result.slice(end), document.getText());
}
function renamed(marked: string, newName: string): string {
  const [document, position] = at(marked);
  return applied(document, provider('rename').provideRenameEdits(document, position, newName));
}

beforeEach(() => {
  editor = resetEditor();
  registerLanguageFeatures(fakeContext() as unknown as vscode.ExtensionContext);
});
afterEach(() => {
  vi.mocked(language.occurrencesAt).mockReset();
  vi.mocked(language.renameEdits).mockReset();
});

describe('renameTarget', () => {
  const found = { name: 'my node', ranges: [{ start: 10, end: 19 }, { start: 30, end: 39 }] };

  it('is the occurrence the cursor is in, with the name without its quotes', () => {
    expect(renameTarget(found, 10)).toEqual({ range: { start: 10, end: 19 }, placeholder: 'my node' });
    expect(renameTarget(found, 39)).toEqual({ range: { start: 30, end: 39 }, placeholder: 'my node' });
  });
});

describe('go to definition', () => {
  it('leads from the second use of a node to its first', () => {
    const [document, position] = at('digraph {\n  a -> b\n  b -> |a\n}');
    const definition = provider('definition').provideDefinition(document, position);
    expect(definition?.uri).toBe(document.uri);
    expect(spot(definition?.range as Range)).toBe('1:2-1:3');
  });

  it('leads nowhere from a keyword, an attribute or a large document', () => {
    expect(provider('definition').provideDefinition(...at('di|graph { a -> b }'))).toBeUndefined();
    expect(provider('definition').provideDefinition(...at('digraph { a [sha|pe=box] }'))).toBeUndefined();
    expect(provider('definition').provideDefinition(...at(`digraph { |a -> a }${PADDING}`))).toBeUndefined();
  });
});

describe('references and highlights', () => {
  const TEXT = 'digraph {\n  a -> b\n  subgraph cluster_x { "a":n }\n  b -> |a [shape=box]\n}';

  it('finds every use of the node, in the order of the text', () => {
    const [document, position] = at(TEXT);
    const references = provider('references').provideReferences(document, position);
    expect(references.map(({ range }) => spot(range))).toEqual(['1:2-1:3', '2:23-2:26', '3:7-3:8']);
    expect(references.every(({ uri }) => uri === document.uri)).toBe(true);
  });

  it('highlights the same uses', () => {
    const highlights = provider('highlights').provideDocumentHighlights(...at(TEXT));
    expect(highlights.map(({ range }) => spot(range))).toEqual(['1:2-1:3', '2:23-2:26', '3:7-3:8']);
  });

  it('finds nothing off a node, or in a large document', () => {
    expect(provider('references').provideReferences(...at('digraph { a -|> b }'))).toEqual([]);
    expect(provider('highlights').provideDocumentHighlights(...at('digraph { a -> b } |'))).toEqual([]);
    expect(provider('references').provideReferences(...at(`digraph { |a -> a }${PADDING}`))).toEqual([]);
    expect(language.occurrencesAt).toHaveBeenCalledTimes(2);
  });

  it('finds nothing and logs once when the package throws', () => {
    const failure = new Error('broken');
    vi.mocked(language.occurrencesAt).mockImplementation(() => {
      throw failure;
    });
    expect(provider('references').provideReferences(...at('digraph { |a -> b }'))).toEqual([]);
    expect(provider('definition').provideDefinition(...at('digraph { |a -> b }'))).toBeUndefined();
    expect(editor.logged).toEqual([['DOT navigation failed; it shows nothing until the next change.', failure]]);
  });
});

describe('rename', () => {
  it('offers the name under the cursor, without its quotes, on the range of the whole name', () => {
    const target = provider('rename').prepareRename(...at('digraph {\n  a -> "my |node"\n  "my node" -> c\n}'));
    expect(spot(target.range)).toBe('1:7-1:16');
    expect(target.placeholder).toBe('my node');
  });

  it.each([
    ['a keyword', 'di|graph { a -> b }'],
    ['an attribute', 'digraph { a [sha|pe=box] }'],
    ['an edge operator', 'digraph { a -|> b }'],
    ['the name of the graph', 'digraph |G { a }'],
  ])('refuses %s with a message', (_, marked) => {
    expect(() => provider('rename').prepareRename(...at(marked))).toThrow(NOT_A_NODE);
    expect(() => provider('rename').provideRenameEdits(...at(marked), 'x')).toThrow(NOT_A_NODE);
  });

  it('writes the new name over every use, in that document only', () => {
    const [document, position] = at('digraph {\n  |a -> b\n  b -> a:n\n  a [shape=box]\n}');
    const edit = provider('rename').provideRenameEdits(document, position, 'my node');
    expect(edit.replacements.map(({ uri, range, text }) => [uri, spot(range), text])).toEqual([
      [document.uri, '1:2-1:3', '"my node"'],
      [document.uri, '2:7-2:8', '"my node"'],
      [document.uri, '3:2-3:3', '"my node"'],
    ]);
    expect(applied(document, edit)).toBe('digraph {\n  "my node" -> b\n  b -> "my node":n\n  "my node" [shape=box]\n}');
  });

  it('writes a name that needs no quotes without them, over a quoted one too', () => {
    expect(renamed('digraph { "old |name" -> b; "old name" }', 'fresh')).toBe('digraph { fresh -> b; fresh }');
  });

  it('refuses an empty name and a name DOT cannot write, each with its message', () => {
    expect(() => renamed('digraph { |a -> b }', '')).toThrow('A node needs a name.');
    expect(() => renamed('digraph { |a -> b }', 'tail\\')).toThrow(
      'DOT cannot write this name: it has a backslash before a quote or at its end.',
    );
    expect(Object.keys(RENAME_MESSAGES)).toEqual([...language.RENAME_ERRORS]);
  });

  it('refuses in a document over the limit', () => {
    expect(() => provider('rename').prepareRename(...at(`digraph { |a -> a }${PADDING}`))).toThrow(TOO_LARGE);
    expect(() => renamed(`digraph { |a -> a }${PADDING}`, 'b')).toThrow(TOO_LARGE);
  });

  it('refuses and logs once when the package throws', () => {
    const failure = new Error('broken');
    vi.mocked(language.occurrencesAt).mockImplementation(() => {
      throw failure;
    });
    vi.mocked(language.renameEdits).mockImplementation(() => {
      throw failure;
    });
    const refusal = 'The rename failed. The "DOT Language" output has the error.';
    expect(() => provider('rename').prepareRename(...at('digraph { |a -> b }'))).toThrow(refusal);
    expect(() => renamed('digraph { |a -> b }', 'c')).toThrow(refusal);
    expect(editor.logged).toEqual([['DOT navigation failed; it shows nothing until the next change.', failure]]);
  });
});
