// SPDX-License-Identifier: EPL-2.0
/**
 * The words that the drawing of a live sample shows, and their translation.
 * The pages keep the English sample in every language; the words are replaced
 * when a page is built (sample-fence.ts), from the `samples` of a language module.
 *
 * A sample shows the names of its nodes and the values of a few attributes.
 * A name that is also a setting of the same sample stays as it is:
 * `diamond [shape=diamond]` shows which word to write.
 */

import { ofPage } from './pages.ts';
import type { TranslateSample } from './sample-fence.ts';
import type { SampleWords } from './sample-words.ts';

/** Attributes whose value a reader sees. */
const TEXT_ATTRIBUTES = new Set([
  'label', 'xlabel', 'headlabel', 'taillabel',
  'tooltip', 'edgetooltip', 'labeltooltip', 'headtooltip', 'tailtooltip',
]);

const KEYWORDS = new Set(['graph', 'digraph', 'subgraph', 'node', 'edge', 'strict']);

const BARE_NAME = /^[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*$/;

const TOKEN =
  /\/\*[\s\S]*?\*\/|\/\/[^\n]*|(?<=^[^\S\n]*)#[^\n]*|"(?:\\[\s\S]|[^"\\])*"|[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*|-?(?:\.\d+|\d+(?:\.\d*)?)|\s+|[\s\S]/my;

type Role = 'name' | 'graphName' | 'shown' | 'comment' | 'attribute' | 'setting' | 'other';

interface Token {
  text: string;
  role: Role;
}

/** Translates one text, or returns null for a text that it does not know. */
type Translate = (text: string) => string | null;

const COMMENT_START = '<!--';
const COMMENT_END = '-->';

/** The end of an HTML-like value that starts at `start`. */
function htmlEnd(source: string, start: number): number {
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source.startsWith(COMMENT_START, i)) {
      const end = source.indexOf(COMMENT_END, i + COMMENT_START.length);
      if (end < 0) break;
      i = end + COMMENT_END.length - 1;
    } else if (source[i] === '<') depth++;
    else if (source[i] === '>' && --depth === 0) return i + 1;
  }
  throw new Error('an HTML-like value in a sample does not end');
}

function split(source: string): string[] {
  const parts: string[] = [];
  for (let at = 0; at < source.length; at += parts.at(-1)!.length) {
    TOKEN.lastIndex = at;
    parts.push(source[at] === '<' ? source.slice(at, htmlEnd(source, at)) : TOKEN.exec(source)![0]);
  }
  return parts;
}

const isComment = (text: string): boolean => /^(\/\/|\/\*|#)/.test(text);
const isBlank = (text: string): boolean => isComment(text) || /^\s/.test(text);
const isValue = (text: string): boolean => /^(["<]|-?[.\d]|[A-Za-z_\u0080-\uffff])/.test(text);

/**
 * The role of the value of an attribute. Without an attribute this is not DOT, and the parser
 * says so better than an error here would.
 */
const roleIn = (attribute: Token | undefined): Role =>
  TEXT_ATTRIBUTES.has(attribute?.text.toLowerCase() ?? '') ? 'shown' : 'setting';

/** The role of a value, from what stands around it. */
function roleOf(before: Token[], next: string | undefined, inList: boolean, text: string): Role {
  const [previous, attribute] = [before.at(-1), before.at(-2)];
  if (next === '=') return 'attribute';
  if (previous?.text === '=') return roleIn(attribute);
  if (previous?.text === '+') return attribute?.role ?? 'other';
  return roleAfter(previous?.text ?? '', inList, text);
}

/** The role of a value that belongs to no attribute; `word` stands before it. */
function roleAfter(word: string, inList: boolean, text: string): Role {
  if (/^(di)?graph$/i.test(word)) return 'graphName';
  const isName = !inList && word !== ':' && !/^subgraph$/i.test(word);
  return isName && !KEYWORDS.has(text.toLowerCase()) ? 'name' : 'other';
}

function tokens(source: string): Token[] {
  const parts = split(source);
  const solid: Token[] = [];
  let inList = false;
  return parts.map((text, i) => {
    if (isBlank(text)) return { text, role: isComment(text) ? 'comment' : 'other' };
    // Code review: slice() per token makes this quadratic. Revisit if samples grow to thousands
    // of lines.
    const next = parts.slice(i + 1).find((part) => !isBlank(part));
    const role = isValue(text) ? roleOf(solid, next, inList, text) : 'other';
    if (text === '[' || text === ']') inList = text === '[';
    const token: Token = { text, role };
    solid.push(token);
    return token;
  });
}

const unquoted = (text: string): string => (text.startsWith('"') ? text.slice(1, -1) : text);

/** What stands between the pieces of a label: tags, HTML comments, line ends, fields of a record. */
const BETWEEN = /(<!--|-->|<[^>]*>|\\[nlr\n]|[|{}])/;

const TITLE = /(\b(?:TITLE|TOOLTIP)=")([^"]*)/gi;

function replaceInner(text: string, replace: Translate): string | null {
  const inner = text.trim();
  const translated = inner === '' ? null : replace(inner);
  return translated === null ? null : text.replace(inner, () => translated);
}

/** The whole text if it is known, otherwise each of its pieces. Spaces around them stay. */
function mapText(text: string, translate: Translate): string {
  return replaceInner(text, translate) ?? text.split(BETWEEN).map((piece, i) => {
    if (i % 2 === 0) return replaceInner(piece, translate) ?? piece;
    return piece.replace(TITLE, (_, start: string, title: string) => start + (translate(title) ?? title));
  }).join('');
}

function mapComment(comment: string, translate: Translate): string {
  return comment.replace(/^(\/\/|\/\*|#)([\s\S]*?)(\*\/)?$/, (_, start: string, text: string, end = '') =>
    start + (replaceInner(text, translate) ?? text) + end);
}

function mapToken({ text, role }: Token, translate: Translate): string {
  if (role === 'comment') return mapComment(text, translate);
  if (text.startsWith('<')) return `<${mapText(text.slice(1, -1), translate)}>`;
  if (text.startsWith('"')) return `"${mapText(unquoted(text), translate)}"`;
  const translated = translate(text) ?? text;
  const bare = translated === text || (BARE_NAME.test(translated) && !KEYWORDS.has(translated.toLowerCase()));
  return bare ? translated : `"${translated}"`;
}

const KEEPS: ReadonlySet<Role> = new Set<Role>(['attribute', 'setting', 'other']);

/** A piece of a sample, and what stands there in the end. */
interface Mapped extends Token {
  result: string;
}

function mapTokens(source: string, translate: Translate): Mapped[] {
  const all = tokens(source);
  const textsOf = (role: Role): string[] => all.filter((t) => t.role === role).map((t) => unquoted(t.text));
  const settings = new Set(textsOf('setting'));
  const attributes = new Set(textsOf('attribute'));
  const resultOf = (token: Token): string => mapToken(token, (text) => {
    const isSetting = settings.has(text) || (token.role === 'name' && attributes.has(text));
    return isSetting ? null : translate(text);
  });
  return all.map((token) => ({ ...token, result: KEEPS.has(token.role) ? token.text : resultOf(token) }));
}

/** The texts that `known` does not have; those of a label that is not known are its pieces. */
export function unknownTexts(source: string, known: ReadonlySet<string>): string[] {
  const texts = new Set<string>();
  mapTokens(source, (text) => {
    if (known.has(text)) return text;
    if (!BETWEEN.test(text)) texts.add(text);
    return null;
  });
  return [...texts];
}

/** Throws if two names of a sample become one, because the two nodes would, too. */
function assertNamesDiffer(mapped: readonly Mapped[]): void {
  const from = new Map<string, string>();
  for (const { text, result } of mapped.filter(({ role }) => role === 'name')) {
    const [before, after] = [unquoted(text), unquoted(result)];
    const other = from.get(after) ?? before;
    if (other !== before) throw new Error(`"${other}" and "${before}" are both "${after}" in a sample`);
    from.set(after, before);
  }
}

/** A quote, or a backslash that is not part of a pair or a code, at the end: either would end the text elsewhere. */
const BREAKS_TEXT = /"|(?<!\\)(?:\\\\)*\\$/;

function wordFor(text: string, words: Readonly<Record<string, string>>): string | null {
  const translated = Object.hasOwn(words, text) ? words[text]! : null;
  if (translated !== null && BREAKS_TEXT.test(translated)) {
    throw new Error(`the translation of "${text}" has a double quote, or a backslash at its end: ${translated}`);
  }
  return translated;
}

/** Throws on a translation that would change the graph and not only its words. */
export function translateSample(source: string, words: Readonly<Record<string, string>>): string {
  const mapped = mapTokens(source, (text) => wordFor(text, words));
  assertNamesDiffer(mapped);
  return mapped.map(({ result }) => result).join('');
}

/**
 * Gives a sample the words of its page, from the languages by prefix. An English page keeps
 * the sample as it is.
 */
export function translateForPage(byPrefix: Readonly<Record<string, SampleWords>>): TranslateSample {
  return (source, page) => {
    const words = ofPage(byPrefix, page);
    return words ? translateSample(source, words) : source;
  };
}
