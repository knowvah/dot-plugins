import * as language from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeDocument, fakeContext, type Hover, type Position, resetEditor } from '../../test/helpers/fake-vscode.js';
import { hoverMarkdown } from './hover.js';
import { MAX_LANGUAGE_BYTES } from './limits.js';
import { registerLanguageFeatures } from './register.js';

vi.mock('vscode', async () => (await import('../../test/helpers/fake-vscode.js')).vscode);
vi.mock('@knowvah/dot-language', { spy: true });

const CARET = '|';
const RANKDIR_URL = 'https://dot-engine.knowvah.com/docs/direction#rankdir';
const RANKDIR_TEXT = [
  '### `rankdir`',
  '',
  '**Applies to:** graph  ',
  '**Values:** TB, LR, BT, RL  ',
  '**Default:** TB  ',
  '**Engines:** dot',
  '',
  `[Documentation](${RANKDIR_URL})`,
].join('\n');

const FACTS: language.HoverFacts = {
  name: 'sample',
  appliesTo: ['node', 'edge'],
  values: null,
  type: 'double',
  default: null,
  engines: 'all',
  status: 'works',
  note: null,
  url: 'https://dot-engine.knowvah.com/docs/sample#sample',
};
const factsOf = (name: string) => language.attribute(name) as language.AttributeInfo;

type Provider = { provideHover(document: FakeDocument, position: Position): Hover | undefined };

let editor: ReturnType<typeof resetEditor>;

/** The hover at the `|` of `marked`, in a document that holds the rest. */
function hoverAt(marked: string): Hover | undefined {
  const document = editor.open('/graphs/a.gv', marked.replace(CARET, ''));
  return editor.provider<Provider>('hover').provideHover(document, document.positionAt(marked.indexOf(CARET)));
}

beforeEach(() => {
  editor = resetEditor();
  registerLanguageFeatures(fakeContext() as unknown as vscode.ExtensionContext);
});
afterEach(() => {
  vi.mocked(language.hoverAt).mockReset();
});

describe('hoverMarkdown', () => {
  it('writes the name, the places, the values, the default, the engines and the link', () => {
    expect(hoverMarkdown(factsOf('rankdir'), 'en', [])).toBe(RANKDIR_TEXT);
  });

  it('writes the type when there is no list of values, and no line for a default that is not there', () => {
    expect(hoverMarkdown(FACTS, 'en', [])).toBe(
      [
        '### `sample`',
        '',
        '**Applies to:** node, edge  ',
        '**Type:** double  ',
        '**Engines:** all',
        '',
        '[Documentation](https://dot-engine.knowvah.com/docs/sample#sample)',
      ].join('\n'),
    );
  });

  it('writes no line for a type that the table lacks', () => {
    expect(hoverMarkdown({ ...FACTS, type: null }, 'en', [])).toContain('**Applies to:** node, edge  \n**Engines:** all\n\n');
  });

  it('writes a note as a paragraph of its own', () => {
    const text = hoverMarkdown({ ...FACTS, note: 'Only with mode=KK.' }, 'en', []);
    expect(text).toContain('**Engines:** all\n\nOnly with mode=KK.\n\n[Documentation]');
  });

  it.each([
    ['ignored', 'Not read.', '**Ignored:** Not read.'],
    ['partial', 'Half of it.', '**Partial:** Half of it.'],
    ['removed', 'Gone.', '**Removed:** Gone.'],
    ['throws', null, '**Throws.**'],
  ] as const)('starts the note with the status %s', (status, note, expected) => {
    expect(hoverMarkdown({ ...FACTS, status, note }, 'en', [])).toContain(`\n\n${expected}\n\n[Documentation]`);
  });

  it('starts the note of an attribute that dot-engine ignores with "Ignored"', () => {
    const facts = factsOf('center');
    expect(facts.status).toBe('ignored');
    expect(hoverMarkdown(facts, 'en', [])).toContain(`\n\n**Ignored:** ${facts.note}\n\n`);
  });

  it('keeps Markdown from reading a fact as markup', () => {
    const facts = { ...FACTS, values: ['avg_dist', 'a*b'], default: '<none>', note: 'See [x] `y` #1 a|b ~c \\N' };
    const text = hoverMarkdown(facts, 'en', []);
    expect(text).toContain('**Values:** avg\\_dist, a\\*b  ');
    expect(text).toContain('**Default:** \\<none\\>  ');
    expect(text).toContain('See \\[x\\] \\`y\\` \\#1 a\\|b \\~c \\\\N');
  });

  it('links to the docs in the language of the editor when dot-engine has them', () => {
    const spanish = '[Documentation](https://dot-engine.knowvah.com/es/docs/direction#rankdir)';
    const english = `[Documentation](${RANKDIR_URL})`;
    expect(hoverMarkdown(factsOf('rankdir'), 'es-MX', ['es'])).toContain(spanish);
    expect(hoverMarkdown(factsOf('rankdir'), 'de', ['es'])).toContain(english);
    expect(hoverMarkdown(factsOf('rankdir'), 'es', [])).toContain(english);
    expect(hoverMarkdown(factsOf('rankdir'), 'es')).toContain(spanish);
  });
});

describe('hover', () => {
  it('shows the facts of rankdir over its name, on the range of the name', () => {
    const hover = hoverAt('digraph {\n  rank|dir=LR\n}');
    expect(hover?.contents.value).toBe(RANKDIR_TEXT);
    expect(hover?.range).toEqual({ start: { line: 1, character: 2 }, end: { line: 1, character: 9 } });
  });

  it('links to the docs in the display language of the editor', () => {
    editor.language = 'es';
    expect(hoverAt('digraph { rank|dir=LR }')?.contents.value).toContain('(https://dot-engine.knowvah.com/es/docs/direction#rankdir)');
    editor.language = 'pt-BR';
    expect(hoverAt('digraph { rank|dir=LR }')?.contents.value).toContain('(https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir)');
    // Greek has no translation of the docs.
    editor.language = 'el';
    expect(hoverAt('digraph { rank|dir=LR }')?.contents.value).toContain(`(${RANKDIR_URL})`);
  });

  it('shows nothing over an unknown attribute, a value or a node', () => {
    expect(hoverAt('digraph { a [colo|ur=red] }')).toBeUndefined();
    expect(hoverAt('digraph { rankdir=L|R }')).toBeUndefined();
    expect(hoverAt('digraph { a| -> b }')).toBeUndefined();
  });

  it('shows nothing in a document over the limit', () => {
    expect(hoverAt(`digraph { rank|dir=LR }${' '.repeat(MAX_LANGUAGE_BYTES)}`)).toBeUndefined();
    expect(language.hoverAt).not.toHaveBeenCalled();
  });

  it('shows nothing and logs once when the package throws', () => {
    const failure = new Error('broken');
    vi.mocked(language.hoverAt).mockImplementation(() => {
      throw failure;
    });
    expect(hoverAt('digraph { rank|dir=LR }')).toBeUndefined();
    expect(hoverAt('digraph { rank|dir=LR }')).toBeUndefined();
    expect(editor.logged).toEqual([['DOT hover failed; it shows nothing until the next change.', failure]]);
  });
});
