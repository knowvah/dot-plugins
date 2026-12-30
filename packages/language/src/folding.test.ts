import { describe, expect, it } from 'vitest';
import { folds } from './folding.js';
import { buildModel } from './model.js';

const foldsOf = (text: string): (readonly number[])[] => folds(buildModel(text));

/** `[text, its folds]` */
const FOLD_CASES: [text: string, expected: number[][]][] = [
  ['digraph { a -> b }', []],
  ['digraph {\n  a -> b\n}', [[0, 2]]],
  ['digraph\n{\n  a\n}\n', [[1, 3]]],
  ['digraph {\n  a [\n    color=red\n  ]\n}', [[0, 4], [1, 3]]],
  ['digraph {\n  subgraph s {\n    a\n  }\n  { b }\n}', [[0, 5], [1, 3]]],
  ['digraph { /* one line */ }', []],
  ['/* two\n   lines */\ndigraph { }', [[0, 1]]],
  ['digraph {\n  /* a\n     b\n     c */\n}', [[0, 4], [1, 3]]],
  ['digraph {\n  // a\n  // b\n}', [[0, 3]]],
  ['digraph {\n  a [label="two\nlines"]\n}', [[0, 3], [1, 2]]],
  ['digraph {\n  a [label=<\n<b>x</b>\n>]\n}', [[0, 4], [1, 3]]],
  ['digraph {\r\n  a\r\n}\r\n', [[0, 2]]],
  ['digraph {\n  a [color=red\n  b -> c\n}', [[0, 3]]],
  ['digraph {\n  a [color=red\n  b [shape=box\n  ]\n}', [[0, 4], [2, 3]]],
  ['digraph {\n  a ]\n  }\n]\n}', [[0, 2]]],
  ['digraph {\n  subgraph s {\n  a\n', []],
  ['digraph {\n  a\n  /* never\n  closed', [[2, 3]]],
  ['digraph {\n  a\n}\ndigraph {\n  b\n}', [[0, 2], [3, 5]]],
  ['{\n  a\n}', [[0, 2]]],
  ['', []],
];

describe('folds', () => {
  it.each(FOLD_CASES)('of %j are %j', (text, expected) => {
    expect(foldsOf(text)).toEqual(expected);
  });

  it('gives one fold each for a block, a list and a block comment that span the same lines', () => {
    expect(foldsOf('digraph {\n\nsubgraph s { a [ /*\n\n\n*/ ] }\n}')).toEqual([[0, 6], [2, 5], [2, 5], [2, 5]]);
    expect(foldsOf('digraph { x\n\n{\n\n\n}\n}')).toEqual([[0, 6], [2, 5]]);
    expect(foldsOf('digraph { x\n\na [\n\n\n]\n}')).toEqual([[0, 6], [2, 5]]);
    expect(foldsOf('digraph { x\n\n/*\n\n\n*/\n}')).toEqual([[0, 6], [2, 5]]);
  });

  it('gives none for a block on one line', () => {
    expect(foldsOf('digraph { subgraph s { a [color=red] /* c */ } }')).toEqual([]);
  });

  it('keeps folds on the same lines apart, in the order of their openers', () => {
    expect(foldsOf('digraph { a [\n] b [\n] }')).toEqual([[0, 2], [0, 1], [1, 2]]);
  });
});
