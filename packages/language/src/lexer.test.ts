import { describe, expect, it } from 'vitest';
import { cases } from '../test/helpers/fixtures.js';
import { tokenAt, tokenize } from './lexer.js';
import { isTrivia, isUnterminated, TOKEN_TYPES, type Token, type TokenType } from './token.js';

type Listed = [type: TokenType, start: number, end: number];

const listed = (text: string): Listed[] => tokenize(text).map(({ type, start, end }) => [type, start, end]);

/** The tokens that are not white space, as `type:text`. */
function words(text: string): string[] {
  return tokenize(text)
    .filter(({ type }) => type !== 'whitespace')
    .map(({ type, start, end }) => `${type}:${text.slice(start, end)}`);
}

/** The one token a text is expected to be. */
function only(text: string): TokenType {
  const tokens = tokenize(text);
  expect(tokens, text).toHaveLength(1);
  expect(tokens[0], text).toMatchObject({ start: 0, end: text.length });
  return (tokens[0] as Token).type;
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

const ALPHABET = [
  ...'{}[]=;,:+-><"\\/*#.\n\r\t  _aZ09é',
  '--', '->', '//', '/*', '*/', '\r\n', '\\"', 'graph', 'Node', 'subgraph', '😀', '\uFEFF', '\f',
];
const RANDOM_TEXTS = 1000;
const MAX_PIECES = 40;

function randomTexts(): string[] {
  const random = seeded(20261229);
  const pick = (): string => ALPHABET[Math.floor(random() * ALPHABET.length)] as string;
  return Array.from({ length: RANDOM_TEXTS }, () =>
    Array.from({ length: Math.floor(random() * MAX_PIECES) }, pick).join(''),
  );
}

describe('tokenize covers any text', () => {
  const texts = randomTexts();

  it('with tokens that start at 0, end at the length, and leave no gap or overlap', () => {
    for (const text of texts) {
      let position = 0;
      for (const token of tokenize(text)) {
        expect(token.start, JSON.stringify(text)).toBe(position);
        expect(token.end, JSON.stringify(text)).toBeGreaterThan(token.start);
        expect(TOKEN_TYPES, JSON.stringify(text)).toContain(token.type);
        position = token.end;
      }
      expect(position, JSON.stringify(text)).toBe(text.length);
    }
  });

  it('with the same tokens when it starts again at any token', () => {
    for (const text of texts.slice(0, 200)) {
      for (const token of tokenize(text)) {
        expect(tokenAt(text, token.start), JSON.stringify(text)).toEqual(token);
      }
    }
  });

  it('with no token for an empty text', () => {
    expect(tokenize('')).toEqual([]);
  });
});

describe('the shared token fixtures', () => {
  const tokenCases = cases<Listed[]>('tokens');

  it('are at least twelve', () => {
    expect(tokenCases.length).toBeGreaterThanOrEqual(12);
  });

  it.each(tokenCases)('$name', ({ text, expected }) => {
    expect(listed(text)).toEqual(expected);
  });

  it('show every token type at least once', () => {
    const seen = new Set(tokenCases.flatMap(({ expected }) => expected.map(([type]) => type)));

    expect(TOKEN_TYPES.filter((type) => !seen.has(type))).toEqual([]);
  });
});

describe('keywords and names', () => {
  it.each(['strict', 'graph', 'digraph', 'subgraph', 'node', 'edge'] as const)('reads %s in any letter case', (word) => {
    expect(only(word)).toBe(word);
    expect(only(word.toUpperCase())).toBe(word);
    expect(only(word[0]?.toUpperCase() + word.slice(1))).toBe(word);
  });

  it('reads DiGraph as one keyword', () => {
    expect(only('DiGraph')).toBe('digraph');
  });

  it('reads a longer name that starts with a keyword as an identifier', () => {
    expect(only('graphs')).toBe('identifier');
    expect(only('node_1')).toBe('identifier');
    expect(only('edgeé')).toBe('identifier');
  });

  it('does not take a letter that only lower-cases to a keyword\'s letter', () => {
    expect(only('edge'.replace('d', '\u{1D41D}'))).toBe('identifier');
    expect(only('STR\u0130CT')).toBe('identifier');
  });

  it('reads letters outside ASCII, a surrogate pair included, as part of a name', () => {
    expect(only('größe')).toBe('identifier');
    expect(only('日本語')).toBe('identifier');
    expect(only('a😀b')).toBe('identifier');
    expect(only('_x9')).toBe('identifier');
  });

  it('ends a name at the first character that is not a letter, a digit or an underscore', () => {
    expect(words('a.b')).toEqual(['identifier:a', 'badCharacter:.', 'identifier:b']);
    expect(words('a-b')).toEqual(['identifier:a', 'badCharacter:-', 'identifier:b']);
  });
});

describe('numerals', () => {
  it.each(['0', '42', '-1', '3.14', '-3.14', '.5', '-.5', '1.'])('reads %s as one numeral', (text) => {
    expect(only(text)).toBe('numeral');
  });

  it('splits a numeral that runs into a name, as Graphviz does', () => {
    expect(words('1e5')).toEqual(['numeral:1', 'identifier:e5']);
    expect(words('00splines')).toEqual(['numeral:00', 'identifier:splines']);
  });

  it('splits at a second dot', () => {
    expect(words('1.2.3')).toEqual(['numeral:1.2', 'numeral:.3']);
    expect(words('1..')).toEqual(['numeral:1.', 'badCharacter:.']);
  });

  it('reads a minus that starts no numeral and no edge as a bad character', () => {
    expect(words('- 1')).toEqual(['badCharacter:-', 'numeral:1']);
    expect(words('-.x')).toEqual(['badCharacter:-', 'badCharacter:.', 'identifier:x']);
  });

  it('reads a minus after a numeral as the sign of the next', () => {
    expect(words('1-2')).toEqual(['numeral:1', 'numeral:-2']);
  });
});

describe('strings', () => {
  it('reads a quoted string with an escaped quote as one token', () => {
    expect(only('"a \\" b"')).toBe('quotedString');
  });

  it('ends a string at the quote after an escaped backslash', () => {
    expect(words('"a\\\\" b')).toEqual(['quotedString:"a\\\\"', 'identifier:b']);
  });

  it('lets a string run over a line end, escaped or not', () => {
    expect(only('"a\\\nb"')).toBe('quotedString');
    expect(only('"a\nb"')).toBe('quotedString');
  });

  it('reads an unterminated string as one token to the end of the text', () => {
    expect(only('"abc')).toBe('quotedString');
    expect(only('"abc\\"')).toBe('quotedString');
    expect(only('"abc\\')).toBe('quotedString');
    expect(only('"abc\n}\n')).toBe('quotedString');
  });

  it('reads an HTML string with nested brackets as one token', () => {
    expect(only('<a<b>c>')).toBe('htmlString');
    expect(only('<<b>bold</b>>')).toBe('htmlString');
    expect(only('<>')).toBe('htmlString');
  });

  it('ends an HTML string where the brackets balance', () => {
    expect(words('<a<b>c>d>')).toEqual(['htmlString:<a<b>c>', 'identifier:d', 'badCharacter:>']);
  });

  it('reads an unterminated HTML string as one token to the end of the text', () => {
    expect(only('<a<b>')).toBe('htmlString');
    expect(only('<')).toBe('htmlString');
  });
});

describe('punctuation and edges', () => {
  it('reads each punctuation mark as its own token', () => {
    expect(tokenize('{}[]=;,:+').map(({ type }) => type)).toEqual([
      'leftBrace', 'rightBrace', 'leftBracket', 'rightBracket', 'equals', 'semicolon', 'comma', 'colon', 'plus',
    ]);
  });

  it('reads the two edge operators', () => {
    expect(words('a->b--c')).toEqual([
      'identifier:a', 'directedEdge:->', 'identifier:b', 'undirectedEdge:--', 'identifier:c',
    ]);
  });

  it('takes the edge operator before a numeral\'s sign', () => {
    expect(words('a--1')).toEqual(['identifier:a', 'undirectedEdge:--', 'numeral:1']);
    expect(words('a->-1')).toEqual(['identifier:a', 'directedEdge:->', 'numeral:-1']);
    expect(words('-->')).toEqual(['undirectedEdge:--', 'badCharacter:>']);
  });

  it('reads one bad character per token', () => {
    expect(words('a @! b')).toEqual(['identifier:a', 'badCharacter:@', 'badCharacter:!', 'identifier:b']);
    expect(words('/ \f')).toEqual(['badCharacter:/', 'badCharacter:\f']);
  });
});

describe('comments', () => {
  it('reads a line comment up to the line end', () => {
    expect(listed('a // b c\nd')).toEqual([
      ['identifier', 0, 1], ['whitespace', 1, 2], ['lineComment', 2, 8], ['whitespace', 8, 9], ['identifier', 9, 10],
    ]);
  });

  it('leaves the carriage return of a CRLF line end out of the comment', () => {
    expect(listed('// b\r\nd')).toEqual([['lineComment', 0, 4], ['whitespace', 4, 6], ['identifier', 6, 7]]);
    expect(listed('# b\r\nd')).toEqual([['hashComment', 0, 3], ['whitespace', 3, 5], ['identifier', 5, 6]]);
  });

  it('does not end a line comment at a carriage return alone, as Graphviz does not', () => {
    expect(only('// a\rb')).toBe('lineComment');
    expect(only('# a\r')).toBe('hashComment');
  });

  it('reads a block comment over several lines', () => {
    expect(words('a /* b\n * c */ d')).toEqual(['identifier:a', 'blockComment:/* b\n * c */', 'identifier:d']);
    expect(only('/**/')).toBe('blockComment');
  });

  it('reads an unterminated block comment as one token to the end of the text', () => {
    expect(only('/* abc')).toBe('blockComment');
    expect(only('/*/')).toBe('blockComment');
  });

  it('reads a # line as one comment', () => {
    expect(only('# x')).toBe('hashComment');
    expect(words('a\n# 12 "file.gv"\nb')).toEqual(['identifier:a', 'hashComment:# 12 "file.gv"', 'identifier:b']);
  });

  it('starts a comment at a # anywhere in a line, as Graphviz and dot-engine do', () => {
    expect(words('a#b\nc')).toEqual(['identifier:a', 'hashComment:#b', 'identifier:c']);
    expect(words('a -> b # why')).toEqual(['identifier:a', 'directedEdge:->', 'identifier:b', 'hashComment:# why']);
  });

  it('does not start a comment inside a string', () => {
    expect(only('"a // b # c /* d"')).toBe('quotedString');
    expect(only('<a // b # c>')).toBe('htmlString');
  });
});

describe('white space', () => {
  it('reads a run of spaces, tabs and line ends as one token', () => {
    expect(only(' \t\r\n\n ')).toBe('whitespace');
  });

  it('reads a byte order mark as white space when no name follows it', () => {
    expect(listed('\uFEFF digraph')).toEqual([['whitespace', 0, 2], ['digraph', 2, 9]]);
    expect(only('\uFEFF')).toBe('whitespace');
  });

  it('reads a byte order mark as the start of a name when a letter or digit follows, as Graphviz does', () => {
    expect(listed('\uFEFFdigraph')).toEqual([['identifier', 0, 8]]);
    expect(listed(' \uFEFF1')).toEqual([['whitespace', 0, 1], ['identifier', 1, 3]]);
  });

  it('does not read other blank characters as white space', () => {
    expect(only('\f')).toBe('badCharacter');
    expect(only('\u00A0')).toBe('identifier');
  });
});

describe('isTrivia', () => {
  it('is true for white space and the three comments only', () => {
    expect(TOKEN_TYPES.filter(isTrivia)).toEqual(['lineComment', 'blockComment', 'hashComment', 'whitespace']);
  });
});

describe('isUnterminated', () => {
  /** Whether the one token of `text` lacks its end. */
  const unterminated = (text: string): boolean => isUnterminated(only(text), text);

  it.each(['"abc', '"', '"abc\\"', '"abc\\\\\\"', '"\\"'])('is true for the quoted string %s', (text) => {
    expect(unterminated(text)).toBe(true);
  });

  it.each(['"abc"', '""', '"abc\\\\"', '"a\\"b"', '"\\\\"'])('is false for the quoted string %s', (text) => {
    expect(unterminated(text)).toBe(false);
  });

  it('tells an HTML string that balances from one that does not', () => {
    expect(unterminated('<a<b>')).toBe(true);
    expect(unterminated('<')).toBe(true);
    expect(unterminated('<a<b>c>')).toBe(false);
    expect(unterminated('<>')).toBe(false);
  });

  it('tells a closed block comment from an open one', () => {
    expect(unterminated('/* abc')).toBe(true);
    expect(unterminated('/*/')).toBe(true);
    expect(unterminated('/* abc *')).toBe(true);
    expect(unterminated('/**/')).toBe(false);
    expect(unterminated('/* a */')).toBe(false);
  });

  it('is false for every other token', () => {
    expect(isUnterminated('lineComment', '// a')).toBe(false);
    expect(isUnterminated('identifier', 'a')).toBe(false);
  });
});
