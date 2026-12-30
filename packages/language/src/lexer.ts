/**
 * The DOT lexer: any text in, tokens out that cover it completely. It never fails; what it cannot read is a
 * `badCharacter`, and an unterminated string or comment is one token to the end of the text, for the parser to
 * report.
 *
 * It follows Graphviz's scanner as dot-engine ports it (`lib/cgraph/scan.l`), not the grammar page, where the two
 * differ: a `#` starts a comment anywhere in a line, a line comment ends at `\n` only, and every character
 * outside ASCII is a letter.
 *
 * A token depends on the text from its start on and on nothing before it, so lexing can start again at any
 * token. The Kotlin lexer of the JetBrains plugin mirrors this file rule for rule.
 */
import { KEYWORDS, type Keyword, type Token, type TokenType } from './token.js';

const BYTE_ORDER_MARK = 0xfeff;
const LAST_ASCII = 0x7f;
const NEWLINE = 0x0a;
const CARRIAGE_RETURN = 0x0d;
const BACKSLASH = 0x5c;
const QUOTE = 0x22;
const LESS_THAN = 0x3c;
const GREATER_THAN = 0x3e;
const SLASH = 0x2f;
const STAR = 0x2a;
const HASH = 0x23;
const MINUS = 0x2d;
const DOT = 0x2e;
const DIGIT_ZERO = 0x30;
const DIGIT_NINE = 0x39;
const UNDERSCORE = 0x5f;
const UPPER_A = 0x41;
const UPPER_Z = 0x5a;
const LOWER_A = 0x61;
const LOWER_Z = 0x7a;
const SPACE = 0x20;
const TAB = 0x09;

/** A keyword is ASCII letters only, so `toLowerCase` cannot turn another letter into one of its letters. */
const ASCII_LETTERS = /^[A-Za-z]+$/;
const KEYWORD_SET: ReadonlySet<string> = new Set(KEYWORDS);

const PUNCTUATION: Readonly<Record<string, TokenType>> = {
  '{': 'leftBrace',
  '}': 'rightBrace',
  '[': 'leftBracket',
  ']': 'rightBracket',
  '=': 'equals',
  ';': 'semicolon',
  ',': 'comma',
  ':': 'colon',
  '+': 'plus',
};

function isDigit(code: number): boolean {
  return code >= DIGIT_ZERO && code <= DIGIT_NINE;
}

/** Graphviz's LETTER: an ASCII letter, an underscore, or any code unit above ASCII. */
function isLetter(code: number): boolean {
  if (code > LAST_ASCII) return true;
  if (code === UNDERSCORE) return true;
  return (code >= LOWER_A && code <= LOWER_Z) || (code >= UPPER_A && code <= UPPER_Z);
}

function isNamePart(code: number): boolean {
  return isLetter(code) || isDigit(code);
}

/**
 * White space at `i`: a space, a tab, a line end, or a byte order mark that no letter or digit follows (one
 * that a letter or digit follows starts a name, as in Graphviz).
 */
function isSpaceAt(text: string, i: number): boolean {
  const code = text.charCodeAt(i);
  if (code === SPACE || code === TAB || code === NEWLINE || code === CARRIAGE_RETURN) return true;
  return code === BYTE_ORDER_MARK && !isNamePart(text.charCodeAt(i + 1));
}

function whitespaceEnd(text: string, start: number): number {
  let i = start + 1;
  while (i < text.length && isSpaceAt(text, i)) i++;
  return i;
}

function nameEnd(text: string, start: number): number {
  let i = start + 1;
  while (isNamePart(text.charCodeAt(i))) i++;
  return i;
}

function wordType(word: string): TokenType {
  if (!ASCII_LETTERS.test(word)) return 'identifier';
  const lower = word.toLowerCase();
  return KEYWORD_SET.has(lower) ? (lower as Keyword) : 'identifier';
}

function digitsEnd(text: string, start: number): number {
  let i = start;
  while (isDigit(text.charCodeAt(i))) i++;
  return i;
}

/**
 * The end of the numeral at `start`, or `start` when none begins there: an optional minus, then digits with an
 * optional dot and more digits, or a dot and digits.
 */
function numeralEnd(text: string, start: number): number {
  const first = text.charCodeAt(start) === MINUS ? start + 1 : start;
  if (text.charCodeAt(first) === DOT) {
    const end = digitsEnd(text, first + 1);
    return end === first + 1 ? start : end;
  }
  const whole = digitsEnd(text, first);
  if (whole === first) return start;
  return text.charCodeAt(whole) === DOT ? digitsEnd(text, whole + 1) : whole;
}

/** After the closing quote, or the end of the text. A backslash takes the next code unit with it. */
function quotedStringEnd(text: string, start: number): number {
  let i = start + 1;
  while (i < text.length) {
    const code = text.charCodeAt(i);
    if (code === QUOTE) return i + 1;
    i += code === BACKSLASH ? 2 : 1;
  }
  return text.length;
}

/** After the `>` that balances the opening `<`, or the end of the text. */
function htmlStringEnd(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === LESS_THAN) depth++;
    else if (code === GREATER_THAN && --depth === 0) return i + 1;
  }
  return text.length;
}

/** Up to the line's `\n`, or the end of the text; the `\r` of a `\r\n` is left out. */
function lineEnd(text: string, start: number): number {
  const newline = text.indexOf('\n', start);
  if (newline < 0) return text.length;
  return text.charCodeAt(newline - 1) === CARRIAGE_RETURN ? newline - 1 : newline;
}

function blockCommentEnd(text: string, start: number): number {
  const close = text.indexOf('*/', start + 2);
  return close < 0 ? text.length : close + 2;
}

function slashToken(text: string, start: number): Token {
  const next = text.charCodeAt(start + 1);
  if (next === SLASH) return { type: 'lineComment', start, end: lineEnd(text, start) };
  if (next === STAR) return { type: 'blockComment', start, end: blockCommentEnd(text, start) };
  return { type: 'badCharacter', start, end: start + 1 };
}

function minusToken(text: string, start: number): Token {
  const next = text.charCodeAt(start + 1);
  if (next === GREATER_THAN) return { type: 'directedEdge', start, end: start + 2 };
  if (next === MINUS) return { type: 'undirectedEdge', start, end: start + 2 };
  return numeralOrBad(text, start);
}

function numeralOrBad(text: string, start: number): Token {
  const end = numeralEnd(text, start);
  return end > start ? { type: 'numeral', start, end } : { type: 'badCharacter', start, end: start + 1 };
}

/** The token that starts with a character that is no white space and no letter. */
function symbolToken(text: string, start: number, code: number): Token {
  switch (code) {
    case QUOTE:
      return { type: 'quotedString', start, end: quotedStringEnd(text, start) };
    case LESS_THAN:
      return { type: 'htmlString', start, end: htmlStringEnd(text, start) };
    case SLASH:
      return slashToken(text, start);
    case HASH:
      return { type: 'hashComment', start, end: lineEnd(text, start) };
    case MINUS:
      return minusToken(text, start);
    default: {
      const punctuation = PUNCTUATION[text.charAt(start)];
      return punctuation === undefined ? numeralOrBad(text, start) : { type: punctuation, start, end: start + 1 };
    }
  }
}

/** The token that starts at `start`, which must be inside the text. */
export function tokenAt(text: string, start: number): Token {
  if (isSpaceAt(text, start)) return { type: 'whitespace', start, end: whitespaceEnd(text, start) };
  const code = text.charCodeAt(start);
  if (isLetter(code)) {
    const end = nameEnd(text, start);
    return { type: wordType(text.slice(start, end)), start, end };
  }
  return symbolToken(text, start, code);
}

/** Every token of `text`, in order: the first starts at 0, each starts where the one before ends. */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (let position = 0; position < text.length; ) {
    const token = tokenAt(text, position);
    tokens.push(token);
    position = token.end;
  }
  return tokens;
}
