/**
 * The tokens of DOT. The names are also the token types in `fixtures/tokens`, and the Kotlin lexer of the
 * JetBrains plugin uses the same ones.
 */

/** The six keywords. DOT reads them in any letter case; the token type is the lower-case word. */
export const KEYWORDS = ['strict', 'graph', 'digraph', 'subgraph', 'node', 'edge'] as const;

export type Keyword = (typeof KEYWORDS)[number];

/** Every token type, in the order `fixtures/README.md` lists them. */
export const TOKEN_TYPES = [
  ...KEYWORDS,
  'identifier',
  'numeral',
  'quotedString',
  'htmlString',
  'leftBrace',
  'rightBrace',
  'leftBracket',
  'rightBracket',
  'equals',
  'semicolon',
  'comma',
  'colon',
  'plus',
  'directedEdge',
  'undirectedEdge',
  'lineComment',
  'blockComment',
  'hashComment',
  'whitespace',
  'badCharacter',
] as const;

export type TokenType = (typeof TOKEN_TYPES)[number];

/** A piece of the text. Offsets are UTF-16 code units; `end` is exclusive. */
export interface Token {
  readonly type: TokenType;
  readonly start: number;
  readonly end: number;
}

const TRIVIA: ReadonlySet<TokenType> = new Set(['whitespace', 'lineComment', 'blockComment', 'hashComment']);

/** White space and comments: the tokens the grammar does not see. */
export function isTrivia(type: TokenType): boolean {
  return TRIVIA.has(type);
}

const BLOCK_COMMENT_MARKS = 4;
const BACKSLASH = '\\';

/** A quoted string ends at a quote that an even number of backslashes precedes: each pair is one backslash. */
function quoteCloses(tokenText: string): boolean {
  const last = tokenText.length - 1;
  if (last < 1 || tokenText[last] !== '"') return false;
  let backslashes = 0;
  while (tokenText[last - 1 - backslashes] === BACKSLASH) backslashes++;
  return backslashes % 2 === 0;
}

/** The lexer ends an HTML string where its brackets first balance, so a closed one has as many `>` as `<`. */
function htmlCloses(tokenText: string): boolean {
  let depth = 0;
  for (const character of tokenText) {
    if (character === '<') depth++;
    else if (character === '>') depth--;
  }
  return depth === 0;
}

/**
 * True for a quoted string, an HTML string or a block comment that ran to the end of the text without its end.
 * `tokenText` is the text of the whole token.
 */
export function isUnterminated(type: TokenType, tokenText: string): boolean {
  switch (type) {
    case 'quotedString':
      return !quoteCloses(tokenText);
    case 'htmlString':
      return !htmlCloses(tokenText);
    case 'blockComment':
      return tokenText.length < BLOCK_COMMENT_MARKS || !tokenText.endsWith('*/');
    default:
      return false;
  }
}
