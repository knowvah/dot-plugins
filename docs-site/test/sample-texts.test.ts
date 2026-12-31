// SPDX-License-Identifier: EPL-2.0
import { describe, expect, it } from 'vitest';
import { KEPT, SAMPLE_TEXTS, type SampleWords } from '../.vitepress/sample-words.ts';
import { translateForPage, translateSample, unknownTexts } from '../.vitepress/sample-texts.ts';

const WORDS = {
  order: 'Bestellung', pay: 'zahlen', 'in stock?': 'auf Lager?', Shop: 'Laden', one: 'eins', two: 'zwei',
  'step \\N': 'Schritt \\N', diamond: 'Raute', 'the first': 'die erste', yes: 'ja, klar',
  label: 'Text', shop: 'graph', 'some <B>bold</B> text': 'Text, <B>fett</B>',
};
const translated = (dot: string): string => translateSample(dot, WORDS);

/** What is replaced, the sample, and the translated sample. */
const REPLACED = [
  ['the names of nodes, everywhere', 'digraph { order -> pay; order [color=red] }', 'digraph { Bestellung -> zahlen; Bestellung [color=red] }'],
  ['quoted text, with its spaces', 'digraph { "in stock?" [xlabel=" one "] }', 'digraph { "auf Lager?" [xlabel=" eins "] }'],
  ['a text that needs quotes now', 'digraph { a -> b [label=yes] }', 'digraph { a -> b [label="ja, klar"] }'],
  ['a name that is a keyword of DOT now', 'digraph { shop }', 'digraph { "graph" }'],
  ['codes in a label', 'digraph { node [label="step \\N"] }', 'digraph { node [label="Schritt \\N"] }'],
  ['the title of a graph', 'digraph { label="Shop" }', 'digraph { label="Laden" }'],
  ['a text in two parts', 'digraph { a [label="one " + "two"] }', 'digraph { a [label="eins " + "zwei"] }'],
  ['an HTML-like label, as one text', 'digraph { a [label=<some <B>bold</B> text>] }', 'digraph { a [label=<Text, <B>fett</B>>] }'],
  ['a text that is the name of an attribute', 'digraph { a [label="one " + "label"] }', 'digraph { a [label="eins " + "Text"] }'],
  ['the pieces of a label with tags', 'digraph { a [label=<<B>one</B><BR/> two>] }', 'digraph { a [label=<<B>eins</B><BR/> zwei>] }'],
  ['the lines of a label', 'digraph { a [label="one\\ntwo\\l"] }', 'digraph { a [label="eins\\nzwei\\l"] }'],
  ['the fields of a record', 'digraph { a [label="one | {<order> two | pay}"] }', 'digraph { a [label="eins | {<order> zwei | zahlen}"] }'],
  ['the cells and titles of a table', 'digraph { a [label=<<TABLE><TR><TD TITLE="the first">one</TD><!-- two --></TR></TABLE>>] }',
    'digraph { a [label=<<TABLE><TR><TD TITLE="die erste">eins</TD><!-- zwei --></TR></TABLE>>] }'],
  ['comments', 'digraph { // one\n  # two\n  /* order */ a [color="#ff0000"] }', 'digraph { // eins\n  # zwei\n  /* Bestellung */ a [color="#ff0000"] }'],
];

describe('translateSample', () => {
  it.each(REPLACED)('replaces %s', (_what, dot, expected) => {
    expect(translated(dot)).toBe(expected);
  });

  it.each([
    ['a name that is a setting of the sample', 'digraph { diamond [shape=diamond] }'],
    ['a name that is an attribute of the sample', 'digraph { a [label=two2, one=1]; one }'],
    ['a label that is a setting of the sample', 'digraph { a -> b [label=one, style=one] }'],
    ['settings', 'digraph { a [id=order, URL="order"]; rank=order }'],
    ['ports and the names of subgraphs', 'digraph { subgraph order { a:pay -> b } }'],
    ['code in a comment', 'digraph { /* order -> pay */ a }'],
    ['words without a translation', 'digraph { ann -> "bob" }'],
  ])('keeps %s', (_what, dot) => {
    expect(translated(dot)).toBe(dot);
  });

  it('refuses to make one node of two', () => {
    expect(() => translateSample('digraph { ship -> send }', { ship: 'senden', send: 'senden' }))
      .toThrow('"ship" and "send" are both "senden" in a sample');
    expect(() => translateSample('graph { hub -- "Nabe" }', { hub: 'Nabe' }))
      .toThrow('"hub" and "Nabe" are both "Nabe" in a sample');
  });

  it('lets two labels have one translation, and a name be there twice', () => {
    expect(translateSample('digraph { a [label=ship]; b [label=send]; a -> b }', { ship: 'senden', send: 'senden' }))
      .toBe('digraph { a [label=senden]; b [label=senden]; a -> b }');
  });

  it.each(['say "hi"', 'ends in \\', 'three \\\\\\'])('refuses the translation %s, which would end the text elsewhere', (word) => {
    expect(() => translateSample('digraph { a [label="one"] }', { one: word })).toThrow(`the translation of "one"`);
  });

  it('leaves text that is not DOT to the parser', () => {
    for (const text of ['= one', '+ one']) expect(translateSample(text, WORDS)).toBe(text);
  });
});

describe('unknownTexts', () => {
  const known = new Set(['order', 'one']);

  it('lists the texts and pieces that are not known, once', () => {
    expect(unknownTexts('digraph shop { a -> order [label="has", color=red]; order [label="one | {a | two}"] }', known))
      .toEqual(['shop', 'a', 'has', 'two']);
  });

  it('rejects an HTML-like value without an end', () => {
    expect(() => unknownTexts('digraph { a [label=<b] }', known)).toThrow('does not end');
    expect(() => unknownTexts('digraph { a [label=<<!-- x>] }', known)).toThrow('does not end');
    expect(() => unknownTexts('digraph { a [label=<<!-->] }', known)).toThrow('does not end');
  });
});

describe('the words of the samples', () => {
  it('are in one list only', () => {
    const translatable = new Set<string>(SAMPLE_TEXTS);
    expect(KEPT.filter((text) => translatable.has(text))).toEqual([]);
  });

  it('are in the language of the page', () => {
    const translate = translateForPage({ xx: { drawing: 'draxing' } as SampleWords });
    expect(translate('digraph { drawing }', 'xx/examples.md')).toBe('digraph { draxing }');
    expect(translate('digraph { drawing }', 'examples.md')).toBe('digraph { drawing }');
    expect(translate('digraph { drawing }', 'constructor/examples.md')).toBe('digraph { drawing }');
  });
});
