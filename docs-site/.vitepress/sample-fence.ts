// SPDX-License-Identifier: EPL-2.0
/**
 * Live samples in documentation pages: a fenced block whose info string is
 * `dot sample [engine=<name>]` becomes a `<DotSample>` (theme/DotSample.vue),
 * with the text in an editor and its drawing beside it. A plain `dot` block
 * stays highlighted source, and a `graphviz` block is drawn by the rule that was
 * there before. All three show their words in the language of the page.
 *
 * This module is used by `config.ts` in Node and by theme components in the
 * browser, so it imports only types.
 */

import type { BuiltinEngine } from '@knowvah/dot-engine';

/** dot-engine exports its engines as a type only. The type check fails here when that changes. */
const ENGINES: Readonly<Record<BuiltinEngine, true>> = {
  dot: true, neato: true, fdp: true, sfdp: true, circo: true, twopi: true, osage: true, patchwork: true,
  // These keep the positions that are in the text.
  nop: true, nop1: true, nop2: true,
};

/** Engines a sample may name. */
export const SAMPLE_ENGINES = Object.keys(ENGINES) as readonly BuiltinEngine[];

const isEngine = (name: string): name is BuiltinEngine => Object.hasOwn(ENGINES, name);

const DEFAULT_ENGINE: BuiltinEngine = 'dot';
const ENGINE_OPTION = 'engine=';

/** The language of a block that shows its source, or is a live sample; also for the highlighter. */
export const DOT_LANGUAGE = 'dot';
/** The language of a block that is drawn when the site is built. */
export const DRAWN_LANGUAGE = 'graphviz';
/** The word after `dot` that makes a live sample. */
const SAMPLE_MARKER = 'sample';
/** An option of the plugin that this site cannot serve: its component is not registered. */
const CLIENT_OPTION = 'client';

export interface SampleInfo {
  engine: BuiltinEngine;
}

/** The part of a markdown-it token the rule reads. */
interface FenceToken {
  info: string;
  content: string;
}

export type FenceRule = (
  tokens: FenceToken[],
  idx: number,
  options: unknown,
  env: { relativePath?: string },
  self: unknown,
) => string;

/** The part of markdown-it the rule is installed on. */
export interface MarkdownLike {
  renderer: { rules: { fence?: FenceRule } };
}

/** The language of a fence, as VitePress reads it (`dot{1}` and `dot:line-numbers` are dot), and the words after it. */
function wordsOf(info: string): { language: string; words: string[] } {
  const language = /^[\w-]*/.exec(info.trim())![0];
  return { language, words: info.trim().slice(language.length).split(/\s+/).filter(Boolean) };
}

/** Whether an info string is that of a live sample. Its options may still be wrong. */
export function isLiveSample(info: string): boolean {
  const { language, words } = wordsOf(info);
  return language === DOT_LANGUAGE && words[0] === SAMPLE_MARKER;
}

/** Throws on a word that looks like a live sample or a drawing, and would be something else. */
function rejectTypingErrors(info: string): void {
  const { language, words } = wordsOf(info);
  if (language === DOT_LANGUAGE && words[0]?.startsWith(SAMPLE_MARKER)) {
    throw new Error(`unknown block "${info.trim()}"; a live sample is "dot sample [engine=<name>]"`);
  }
  if (language === DRAWN_LANGUAGE && words.includes(CLIENT_OPTION)) {
    throw new Error(`"${info.trim()}" cannot be drawn in the browser; use "dot sample"`);
  }
}

/**
 * Reads a fence's info string: the sample's engine, or null for a block that
 * is not a sample. Throws on an engine or an option that does not exist, so
 * that a typing error fails the build instead of showing the wrong drawing.
 */
export function parseSampleInfo(info: string): SampleInfo | null {
  if (!isLiveSample(info)) {
    rejectTypingErrors(info);
    return null;
  }
  const [, ...options] = wordsOf(info).words;
  let engine: string = DEFAULT_ENGINE;
  for (const option of options) {
    if (!option.startsWith(ENGINE_OPTION)) {
      throw new Error(`unknown option "${option}" in a dot sample; use engine=<name>`);
    }
    engine = option.slice(ENGINE_OPTION.length);
  }
  if (!isEngine(engine)) {
    throw new Error(
      `unknown engine "${engine}" in a dot sample; use one of ${SAMPLE_ENGINES.join(', ')}`,
    );
  }
  return { engine };
}

/** Whether a fence holds a graph, live or not. */
const isGraph = (info: string): boolean => [DOT_LANGUAGE, DRAWN_LANGUAGE].includes(wordsOf(info).language);

/** Returns the text of a sample as a page shows it: in the language of the page. */
export type TranslateSample = (source: string, page: string) => string;

/**
 * Installs the sample rule in front of the current fence rule. The text goes
 * percent-encoded into an attribute: the page is compiled as a Vue template,
 * where `{{`, quotes and `</script>` would otherwise mean something.
 */
export function sampleMarkdown(md: MarkdownLike, translate: TranslateSample = (source) => source): void {
  const next = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx]!;
    let sample: SampleInfo | null;
    try {
      sample = parseSampleInfo(token.info);
      if (isGraph(token.info)) token.content = translate(token.content, env.relativePath ?? '');
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new Error(`${env.relativePath ?? 'page'}: ${reason}`, { cause });
    }
    if (!sample) return next ? next(tokens, idx, options, env, self) : '';
    const source = encodeURIComponent(token.content.replace(/\n$/, ''));
    return `<DotSample source="${source}" engine="${sample.engine}"></DotSample>\n`;
  };
}

/**
 * Prefixes the ids of an SVG and the references to them. Every drawing numbers
 * its ids from the start (`node1_l_0`), so without this a gradient in the
 * second drawing on a page would use the first drawing's colours.
 */
export function scopeSvgIds(svg: string, prefix: string): string {
  const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  return svg.replace(
    /( id="|url\(#|href="#)([^")]+)/g,
    (whole, before: string, id: string) => (ids.has(id) ? `${before}${prefix}${id}` : whole),
  );
}
