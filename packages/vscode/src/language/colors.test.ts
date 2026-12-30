import * as language from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Color,
  type ColorInformation,
  type ColorPresentation,
  type FakeDocument,
  fakeContext,
  type Position,
  type Range,
  resetEditor,
} from '../../test/helpers/fake-vscode.js';
import { isInQuotes, pickedText, toRgba, toUnitColor } from './colors.js';
import { MAX_LANGUAGE_BYTES } from './limits.js';
import { registerLanguageFeatures } from './register.js';

vi.mock('vscode', async () => (await import('../../test/helpers/fake-vscode.js')).vscode);
vi.mock('@knowvah/dot-language', { spy: true });

const RED = new Color(1, 0, 0, 1);
const HALF_RED = new Color(1, 0, 0, 0.5);

interface Provider {
  provideDocumentColors(document: FakeDocument): ColorInformation[];
  provideColorPresentations(color: Color, context: { document: FakeDocument; range: Range }): ColorPresentation[];
}

let editor: ReturnType<typeof resetEditor>;

const provider = () => editor.provider<Provider>('colors');
const open = (text: string) => editor.open('/graphs/a.gv', text);
const cut = (document: FakeDocument, { start, end }: Range) =>
  document.getText().slice(document.offsetAt(start as Position), document.offsetAt(end as Position));

/** Each colour of `text` as `[the text of its range, red, green, blue, alpha]`. */
function colorsOf(text: string): unknown[][] {
  const document = open(text);
  return provider()
    .provideDocumentColors(document)
    .map(({ range, color }) => [cut(document, range), color.red, color.green, color.blue, color.alpha]);
}

/** The text after `picked` is chosen for the colour number `index` of `text`, and the label of the choice. */
function pick(text: string, picked: Color, index = 0): { text: string; labels: string[] } {
  const document = open(text);
  const { range } = provider().provideDocumentColors(document)[index] as ColorInformation;
  const presentations = provider().provideColorPresentations(picked, { document, range });
  const [{ textEdit }] = presentations as [ColorPresentation];
  const [start, end] = [textEdit?.range.start, textEdit?.range.end].map((position) => document.offsetAt(position as Position));
  const after = `${text.slice(0, start)}${textEdit?.newText}${text.slice(end)}`;
  return { text: after, labels: presentations.map(({ label }) => label) };
}

beforeEach(() => {
  editor = resetEditor();
  registerLanguageFeatures(fakeContext() as unknown as vscode.ExtensionContext);
});
afterEach(() => {
  vi.mocked(language.colorsIn).mockReset();
  vi.mocked(language.colorText).mockReset();
});

describe('the conversions', () => {
  it('turn bytes into parts of one, and back by rounding', () => {
    expect(toUnitColor([255, 0, 51, 255])).toEqual([1, 0, 0.2, 1]);
    expect(toRgba([1, 0, 0.2, 1])).toEqual([255, 0, 51, 255]);
    expect(toRgba([0.5, 0.499, 0.002, 0.5])).toEqual([128, 127, 1, 128]);
  });

  it('write a picked colour with quotes unless it is inside quotes already', () => {
    expect(pickedText([1, 0, 0, 1], false)).toBe('"#ff0000"');
    expect(pickedText([1, 0, 0, 1], true)).toBe('#ff0000');
    expect(pickedText([1, 0, 0, 0.5], false)).toBe('"#ff000080"');
  });

  it('tell whether a colour stands inside a quoted value', () => {
    const text = 'digraph { a [color=red, fillcolor="blue:green"] }';
    const model = language.buildModel(text);
    expect(isInQuotes(model, text.indexOf('red'))).toBe(false);
    expect(isInQuotes(model, text.indexOf('blue'))).toBe(true);
    expect(isInQuotes(model, text.indexOf('green'))).toBe(true);
    expect(isInQuotes(model, text.indexOf('digraph'))).toBe(false);
    expect(isInQuotes(language.buildModel('digraph { a [color] }'), 14)).toBe(false);
  });
});

describe('document colours', () => {
  it('shows red on the range of "red"', () => {
    expect(colorsOf('digraph { a [color=red] }')).toEqual([['red', 1, 0, 0, 1]]);
  });

  it('shows each colour of a list, and the alpha of a colour that has one', () => {
    expect(colorsOf('digraph {\n  a [color="red:blue"]\n  b [fillcolor="#00ff0080"]\n}')).toEqual([
      ['red', 1, 0, 0, 1],
      ['blue', 0, 0, 1, 1],
      ['#00ff0080', 0, 1, 0, 128 / 255],
    ]);
  });

  it('gives positions on the right lines', () => {
    const [second] = provider().provideDocumentColors(open('digraph {\n  a [color=blue]\n}'));
    expect(second?.range).toEqual({ start: { line: 1, character: 11 }, end: { line: 1, character: 15 } });
  });

  it('shows nothing for a colour of a colour scheme', () => {
    expect(colorsOf('digraph { node [colorscheme=accent3]; a [color="/accent3/1"]; b [color=2] }')).toEqual([]);
  });

  it('shows nothing in a document over the limit', () => {
    expect(colorsOf(`digraph { a [color=red] }${' '.repeat(MAX_LANGUAGE_BYTES)}`)).toEqual([]);
    expect(language.colorsIn).not.toHaveBeenCalled();
  });

  it('shows nothing and logs once when the package throws', () => {
    const failure = new Error('broken');
    vi.mocked(language.colorsIn).mockImplementation(() => {
      throw failure;
    });
    expect(colorsOf('digraph { a [color=red] }')).toEqual([]);
    expect(colorsOf('digraph { a [color=blue] }')).toEqual([]);
    expect(editor.logged).toEqual([['DOT colours failed; it shows nothing until the next change.', failure]]);
  });
});

describe('the colour picker', () => {
  it('writes a picked colour in quotes over a colour without them', () => {
    expect(pick('digraph { a [color=blue] }', RED)).toEqual({ text: 'digraph { a [color="#ff0000"] }', labels: ['#ff0000'] });
    expect(pick('digraph { a [color=blue] }', HALF_RED)).toEqual({
      text: 'digraph { a [color="#ff000080"] }',
      labels: ['#ff000080'],
    });
  });

  it('writes inside the quotes that are there, and over one colour of a list', () => {
    expect(pick('digraph { a [color="blue"] }', RED).text).toBe('digraph { a [color="#ff0000"] }');
    expect(pick('digraph { a [color="blue:green;0.5"] }', HALF_RED, 1).text).toBe('digraph { a [color="blue:#ff000080;0.5"] }');
    expect(pick('digraph { a [color="0.5 1 1"] }', RED).text).toBe('digraph { a [color="#ff0000"] }');
  });

  it('offers nothing in a document over the limit', () => {
    const document = open(`digraph { a [color=red] }${' '.repeat(MAX_LANGUAGE_BYTES)}`);
    const range = { start: document.positionAt(19), end: document.positionAt(22) } as Range;
    expect(provider().provideColorPresentations(RED, { document, range })).toEqual([]);
  });

  it('offers nothing and logs once when the package throws', () => {
    const document = open('digraph { a [color=red] }');
    const range = { start: document.positionAt(19), end: document.positionAt(22) } as Range;
    const failure = new Error('broken');
    vi.mocked(language.colorText).mockImplementation(() => {
      throw failure;
    });
    expect(provider().provideColorPresentations(RED, { document, range })).toEqual([]);
    expect(editor.logged).toEqual([['DOT colours failed; it shows nothing until the next change.', failure]]);
  });
});
