/**
 * The rules for names and values. An id is written in several ways (`a`, `"a"`, `"a" + ""`); what it stands
 * for is its text. Pure functions; the Kotlin side has the same ones with the same test cases.
 */
import { tokenize } from './lexer.js';
import { isUnterminated, type Token } from './token.js';

const QUOTE = '"';
/** A backslash and the character it takes with it. */
const ESCAPE = /\\([\s\S])/g;

/** The text of one quoted string: `\"` is a quote, a backslash before a newline joins two lines, the rest stays. */
function unquote(source: string): string {
  const inner = source.slice(1, isUnterminated('quotedString', source) ? undefined : -1);
  return inner.replace(ESCAPE, (escape, character: string) => {
    if (character === QUOTE) return QUOTE;
    return character === '\n' ? '' : escape;
  });
}

/** What is between the outer brackets of an HTML string. */
function htmlContent(source: string): string {
  return source.slice(1, isUnterminated('htmlString', source) ? undefined : -1);
}

function stringTokens(raw: string): Token[] {
  return tokenize(raw).filter(({ type }) => type === 'quotedString' || type === 'htmlString');
}

/** True when the id is one HTML string. Such a name or value is left as it is everywhere. */
export function isHtmlId(raw: string): boolean {
  if (!raw.startsWith('<')) return false;
  return stringTokens(raw).length === 1;
}

/**
 * The text an id stands for: the id without its quotes, with `\"` unescaped; strings joined by `+` are one
 * text. An identifier or a numeral is its own text, and so is an HTML string on its own, brackets included.
 * `raw` is the source of the whole id.
 */
export function idText(raw: string): string {
  const first = raw.charAt(0);
  if (first !== QUOTE && first !== '<') return raw;
  const parts = stringTokens(raw);
  if (parts.length === 1 && first === '<') return raw;
  return parts
    .map(({ type, start, end }) => {
      const source = raw.slice(start, end);
      return type === 'quotedString' ? unquote(source) : htmlContent(source);
    })
    .join('');
}

/**
 * A name as it is written in DOT: as it is when it is a numeral or an identifier that is no keyword, in quotes
 * otherwise. The lexer decides, so what is written always reads back as one id.
 *
 * A name with a backslash right before a quote, or at its end, has no spelling in DOT; `idText` of the result
 * then differs from the name, which is how a caller can tell.
 */
export function quoteIfNeeded(name: string): string {
  const tokens = tokenize(name);
  const [only] = tokens;
  if (tokens.length === 1 && (only?.type === 'identifier' || only?.type === 'numeral')) return name;
  return `${QUOTE}${name.replaceAll(QUOTE, '\\"')}${QUOTE}`;
}
