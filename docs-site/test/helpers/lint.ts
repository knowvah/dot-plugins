// SPDX-License-Identifier: EPL-2.0
/** Compares a translated page with its English page. The checks return what they find; they never throw. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMarkdownRenderer } from 'vitepress';
import { PUBLIC_FOLDER } from '../../.vitepress/pages.ts';
import { isLiveSample } from '../../.vitepress/sample-fence.ts';
import { parseSourceHash, splitFrontMatter } from '../../.vitepress/source-hash.ts';
import { EN_COMPONENTS, type ComponentStrings } from '../../.vitepress/theme/strings.ts';

/** The components that authors write as a tag in a page. There are none yet. */
export const COMPONENT_TAGS: readonly string[] = [];

export const CHECKS = ['page', 'code', 'links', 'sourceHash', 'tags', 'anchors', 'controls', 'includes'] as const;

export interface Violation {
  check: (typeof CHECKS)[number];
  file: string;
  message: string;
}
/** A violation before the name of the page is added. */
type Finding = Omit<Violation, 'file'>;

interface Fence {
  info: string;
  body: string;
}

export interface ParsedPage {
  /** The front matter without its `---` lines; empty if there is none. */
  front: string;
  fences: Fence[];
  /** The text and the HTML in it, without code; a line for each paragraph. */
  prose: string;
  /** Where the links go: those of the text, then those of the front matter. */
  links: string[];
  /** The fixed anchors of the headings, written as `{#name}`. */
  anchors: string[];
}

// The parser of VitePress, so that a block in a list or a link with a reference is what it is
// on the page.
const md = await createMarkdownRenderer('.');
type Token = ReturnType<typeof md.parse>[number];

const TEXT_TOKENS: readonly string[] = ['text', 'image', 'html_inline', 'html_block'];
const BREAKS: readonly string[] = ['softbreak', 'hardbreak'];

function textOf({ type, content }: Token): string {
  if (TEXT_TOKENS.includes(type)) return content;
  return BREAKS.includes(type) ? '\n' : '';
}

const HREF = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;

function linksOf(token: Token): string[] {
  if (token.type === 'link_open') return [token.attrGet('href') ?? ''];
  if (token.type === 'image') return [token.attrGet('src') ?? ''];
  if (!token.type.startsWith('html_')) return [];
  return [...token.content.matchAll(HREF)].map((match) => (match[1] ?? match[2] ?? match[3])!);
}

/** The values of `link` in the front matter, at any depth. */
function frontLinks(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) =>
    key === 'link' && typeof inner === 'string' ? [inner] : frontLinks(inner),
  );
}

/** The anchor that a heading fixes. VitePress makes one from the words of every other heading. */
function fixedAnchors(blocks: readonly Token[], body: string): string[] {
  const lines = body.split('\n');
  return blocks
    .filter(({ type }) => type === 'heading_open')
    .flatMap(({ map }) => /\{#([^\s}]+)\}\s*$/.exec(lines[map![0]]!)?.[1] ?? []);
}

export function parsePage(markdown: string): ParsedPage {
  const { front, body } = splitFrontMatter(markdown);
  // Only `render` reads front matter, and leaves it in `env`.
  const env: { frontmatter?: unknown } = {};
  md.render(`---\n${front}\n---\n`, env);
  const blocks = md.parse(body, {});
  const pieces = blocks.map((block) => block.children ?? [block]);
  return {
    front,
    fences: blocks
      .filter(({ type }) => type === 'fence')
      .map(({ info, content }) => ({ info: info.trim(), body: content.replace(/\n$/, '') })),
    prose: pieces.map((tokens) => tokens.map(textOf).join('')).filter(Boolean).join('\n'),
    links: [...pieces.flat().flatMap(linksOf), ...frontLinks(env.frontmatter)],
    anchors: fixedAnchors(blocks, body),
  };
}

/** The links to pages and files of this site: in the text, and in the front matter. */
export const internalLinks = ({ links }: ParsedPage): string[] => links.filter((link) => /^\/(?!\/)/.test(link));

/** 1: the same blocks, in the same order, with the same text. */
export function checkCode(en: ParsedPage, tr: ParsedPage): Finding[] {
  if (en.fences.length !== tr.fences.length) {
    return [{ check: 'code', message: `${tr.fences.length} blocks, in English ${en.fences.length}` }];
  }
  return en.fences.flatMap(({ info, body }, i) => {
    const other = tr.fences[i]!;
    const message = `block ${i + 1} (${info}) differs from the English one`;
    return other.info === info && other.body === body ? [] : [{ check: 'code', message }];
  });
}

/** 2: a link stays in the language, or goes to a file in `public/`. */
function checkLinks(tr: ParsedPage, prefix: string, publicFiles: readonly string[]): Finding[] {
  const stays = (link: string): boolean => {
    const first = link.split(/[/?#]/)[1]!;
    return first === prefix || publicFiles.includes(first);
  };
  return internalLinks(tr)
    .filter((link) => !stays(link))
    .map((link) => ({ check: 'links', message: `${link} does not start with /${prefix}/` }));
}

/** 3: the page says which English text it was made from. */
function checkSourceHash({ front }: ParsedPage): Finding[] {
  if (parseSourceHash(`---\n${front}\n---`) !== undefined) return [];
  const isThere = /^sourceHash:/m.test(front);
  return [{ check: 'sourceHash', message: isThere ? 'it is not 64 hexadecimal digits in lower case' : 'there is none' }];
}

/** 4: each component as often as in English. */
function checkTags(en: ParsedPage, tr: ParsedPage, tags: readonly string[]): Finding[] {
  return tags.flatMap((tag) => {
    const count = ({ prose }: ParsedPage): number => prose.split(new RegExp(`<${tag}\\b`)).length - 1;
    const message = `<${tag}> is there ${count(tr)} times, in English ${count(en)} times`;
    return count(en) === count(tr) ? [] : [{ check: 'tags', message }];
  });
}

/** 5: the anchors that other pages link to. Without one, a link leads to the top of the page. */
const checkAnchors = (en: ParsedPage, tr: ParsedPage): Finding[] =>
  en.anchors
    .filter((anchor) => !tr.anchors.includes(anchor))
    .map((anchor) => ({ check: 'anchors', message: `no heading has {#${anchor}}` }));

/** A letter or digit of a script that puts spaces between words. Chinese, Japanese and Korean words touch the next. */
const WORD_CHARACTER =
  '[[\\p{L}\\p{N}]--[\\p{scx=Han}\\p{scx=Hiragana}\\p{scx=Katakana}\\p{scx=Hangul}]]';

function hasWord(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<!${WORD_CHARACTER})${escaped}(?!${WORD_CHARACTER})`, 'v').test(text);
}

/**
 * 6: where the English text names a control of a live sample, the translation uses the word
 * that the control shows. A page without a sample uses the same words as ordinary ones, and
 * a language must be free to inflect them there.
 */
export function checkControls(en: ParsedPage, tr: ParsedPage, strings: ComponentStrings): Finding[] {
  if (!en.fences.some(({ info }) => isLiveSample(info))) return [];
  const keys = Object.keys(EN_COMPONENTS) as (keyof ComponentStrings)[];
  return keys.flatMap((key) => {
    const [english, shown] = [EN_COMPONENTS[key], strings[key]];
    if (shown === english || !hasWord(en.prose, english)) return [];
    // The shown word may contain the English one, so that is looked for in the rest.
    const rest = tr.prose.split(shown).join(' ');
    return [
      ...(hasWord(tr.prose, shown) ? [] : [`"${shown}" is missing (${key})`]),
      ...(hasWord(rest, english) ? [`"${english}" is left in English (${key})`] : []),
    ].map((message) => ({ check: 'controls' as const, message }));
  });
}

/** 7: a translation holds its own text. */
const checkIncludes = ({ prose }: ParsedPage): Finding[] =>
  prose.includes('<!--@include:') ? [{ check: 'includes', message: 'an @include is left' }] : [];

/** Everything that is wrong with the page `prefix/page` below `root`. */
export function lintPage(
  root: string,
  prefix: string,
  page: string,
  strings: ComponentStrings,
  tags: readonly string[] = COMPONENT_TAGS,
): Violation[] {
  const file = `${prefix}/${page}`;
  if (!existsSync(join(root, page))) return [{ check: 'page', file, message: 'there is no English page' }];
  const [en, tr] = [page, file].map((path) => parsePage(readFileSync(join(root, path), 'utf8')));
  const publicFolder = join(root, PUBLIC_FOLDER);
  const publicFiles = existsSync(publicFolder) ? readdirSync(publicFolder) : [];
  return [
    ...checkCode(en!, tr!),
    ...checkLinks(tr!, prefix, publicFiles),
    ...checkSourceHash(tr!),
    ...checkTags(en!, tr!, tags),
    ...checkAnchors(en!, tr!),
    ...checkControls(en!, tr!, strings),
    ...checkIncludes(tr!),
  ].map((finding) => ({ ...finding, file }));
}
