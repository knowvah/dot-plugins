import * as language from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeDocument, fakeContext, type FoldingRange, resetEditor } from '../../test/helpers/fake-vscode.js';
import { toFoldingRanges } from './folding.js';
import { MAX_LANGUAGE_BYTES } from './limits.js';
import { registerLanguageFeatures } from './register.js';

vi.mock('vscode', async () => (await import('../../test/helpers/fake-vscode.js')).vscode);
vi.mock('@knowvah/dot-language', { spy: true });

type Provider = { provideFoldingRanges(document: FakeDocument): FoldingRange[] };

let editor: ReturnType<typeof resetEditor>;

const foldsOf = (text: string): number[][] =>
  editor
    .provider<Provider>('folding')
    .provideFoldingRanges(editor.open('/graphs/a.gv', text))
    .map(({ start, end }) => [start, end]);

beforeEach(() => {
  editor = resetEditor();
  registerLanguageFeatures(fakeContext() as unknown as vscode.ExtensionContext);
});
afterEach(() => {
  vi.mocked(language.folds).mockReset();
});

describe('toFoldingRanges', () => {
  const LINES = ['digraph {', '  a [', '    shape=box', '  ] [', '    color=red ]', '  /* one', '     two */', '}'];
  const lineText = (line: number) => LINES[line] as string;

  it('leaves the line of a closing bracket in view when the line starts with it', () => {
    expect(toFoldingRanges([[0, 7]], lineText)).toEqual([[0, 6]]);
    expect(toFoldingRanges([[1, 3]], lineText)).toEqual([[1, 2]]);
  });

  it('hides the last line when something stands before the closing bracket, and all of a comment', () => {
    expect(toFoldingRanges([[3, 4]], lineText)).toEqual([[3, 4]]);
    expect(toFoldingRanges([[5, 6]], lineText)).toEqual([[5, 6]]);
  });

  it('drops a fold that has nothing left to hide', () => {
    expect(toFoldingRanges([[2, 3]], lineText)).toEqual([]);
    expect(toFoldingRanges([], lineText)).toEqual([]);
  });

  it('keeps the order of the folds', () => {
    const all: language.Fold[] = [[0, 7], [1, 3], [3, 4], [5, 6]];
    expect(toFoldingRanges(all, lineText)).toEqual([[0, 6], [1, 2], [3, 4], [5, 6]]);
  });
});

describe('folding ranges', () => {
  it('gives one range for a block of several lines', () => {
    expect(foldsOf('digraph {\n  a -> b\n  b -> c\n}\n')).toEqual([[0, 2]]);
  });

  it('gives a range for each block, list and comment, and none for what is on one line', () => {
    const text = '/* a\n   header */\ndigraph {\n  subgraph cluster_a {\n    a [\n      shape=box\n    ]\n  }\n  b [color=red]\n}\n';
    expect(foldsOf(text)).toEqual([[0, 1], [2, 8], [3, 6], [4, 5]]);
  });

  it('gives no range for a block of two lines, which has nothing to hide', () => {
    expect(foldsOf('digraph {\n}')).toEqual([]);
  });

  it('gives nothing for a document over the limit', () => {
    expect(foldsOf(`digraph {\n  a\n}${' '.repeat(MAX_LANGUAGE_BYTES)}`)).toEqual([]);
    expect(language.folds).not.toHaveBeenCalled();
  });

  it('gives nothing and logs once when the package throws', () => {
    const failure = new Error('broken');
    vi.mocked(language.folds).mockImplementation(() => {
      throw failure;
    });
    expect(foldsOf('digraph {\n  a\n}')).toEqual([]);
    expect(foldsOf('digraph {\n  a\n}')).toEqual([]);
    expect(editor.logged).toEqual([['DOT folding failed; it shows nothing until the next change.', failure]]);
  });
});
