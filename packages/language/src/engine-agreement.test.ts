/**
 * The guard against flagging a valid file: wherever the parser reports a syntax error, dot-engine, which draws
 * the preview, must refuse the text too. Do not weaken it; if the two disagree and the cause is not in the
 * parser, stop and ask (the brief's stop condition 4).
 *
 * The other way round holds as well on every text here: what the engine refuses as a syntax error, the parser
 * reports. An edge operator that does not fit the graph is the exception: the engine refuses it, and here it is
 * a check of its own (`edge-operator`), not a syntax error.
 */
import { parse as engineParse } from '@knowvah/dot-engine';
import { describe, expect, it } from 'vitest';
import { cases } from '../test/helpers/fixtures.js';
import { tokenize } from './lexer.js';
import { parse } from './parser.js';

/** The engine's codes for `--` in a digraph and `->` in a graph. */
const EDGE_OPERATOR_CODES = ['EDGE_OP_UNDIRECTED_IN_DIRECTED', 'EDGE_OP_DIRECTED_IN_UNDIRECTED'];
/** A fixture with more tokens than this is not taken apart token by token: the deep-nesting one. */
const MAX_TOKENS_TO_DELETE = 400;
const RANDOM_TEXTS = 600;
const MAX_PIECES = 14;

/** The engine's code for `text`, or null when it parses. */
function engineRefusal(text: string): string | null {
  try {
    engineParse(text);
    return null;
  } catch (error) {
    return String((error as { code?: unknown }).code ?? error);
  }
}

const reportsError = (text: string): boolean => parse(text).errors.length > 0;

/** `text` with one token left out, once for each of its tokens. */
function withOneTokenDeleted(text: string): string[] {
  const tokens = tokenize(text);
  if (tokens.length > MAX_TOKENS_TO_DELETE) return [];
  return tokens.map(({ start, end }) => text.slice(0, start) + text.slice(end));
}

/** A small seeded generator (mulberry32), so a failure can be run again. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES = [
  'a', 'b', 'c', '1', '-2.5', '"s"', '"t" + "u"', '<h>', 'x=y', 'node', 'edge', 'graph', 'subgraph', 'subgraph s',
  'strict', 'digraph', '->', '--', '{', '}', '{', '}', '[', ']', '[', ']', '=', ';', ',', ':', '+', '// c\n',
  '/* c */', '# c\n', '@', '\n',
];

/** Texts made of DOT's pieces in random order, inside a digraph or bare. Most are not DOT. */
function randomTexts(): string[] {
  const random = seeded(4);
  const piece = (): string => PIECES[Math.floor(random() * PIECES.length)] as string;
  return Array.from({ length: RANDOM_TEXTS }, (_, index) => {
    const body = Array.from({ length: 1 + Math.floor(random() * MAX_PIECES) }, piece).join(' ');
    return index % 4 === 0 ? body : `digraph { ${body} }`;
  });
}

const syntaxCases = cases<{ firstError: number | null }>('syntax');
const validTexts = syntaxCases.filter(({ expected }) => expected.firstError === null).map(({ text }) => text);

const AGREEMENT_SET: ReadonlyMap<string, readonly string[]> = new Map([
  ['the syntax fixtures', syntaxCases.map(({ text }) => text)],
  ['each valid fixture with one token deleted, at every position', validTexts.flatMap(withOneTokenDeleted)],
  ['random pieces of DOT', randomTexts()],
]);

describe.each([...AGREEMENT_SET])('the parser and dot-engine on %s', (_title, texts) => {
  it('has texts to compare, some refused and some not', () => {
    expect(texts.length).toBeGreaterThan(50);
    expect(texts.some(reportsError)).toBe(true);
    expect(texts.some((text) => !reportsError(text))).toBe(true);
  });

  it('never reports a syntax error in a text the engine accepts', () => {
    const flaggedButValid = texts.filter((text) => reportsError(text) && engineRefusal(text) === null);

    expect(flaggedButValid).toEqual([]);
  });

  it('reports every text the engine refuses, but for a wrong edge operator', () => {
    const missed = texts
      .filter((text) => !reportsError(text))
      .map((text) => ({ text, code: engineRefusal(text) }))
      .filter(({ code }) => code !== null && !EDGE_OPERATOR_CODES.includes(code));

    expect(missed).toEqual([]);
  });
});

describe('a wrong edge operator', () => {
  it.each([
    ['digraph { a -- b }', 'EDGE_OP_UNDIRECTED_IN_DIRECTED'],
    ['graph { a -> b }', 'EDGE_OP_DIRECTED_IN_UNDIRECTED'],
  ])('in %s is refused by the engine and is no syntax error here', (text, code) => {
    expect(engineRefusal(text)).toBe(code);
    expect(parse(text).errors).toEqual([]);
  });
});
