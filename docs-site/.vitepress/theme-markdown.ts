// SPDX-License-Identifier: EPL-2.0
/**
 * The texts that VitePress writes into a page with its Markdown: the button of
 * a code block, the titles of `::: tip` and `::: warning`, and the label of the
 * link on a heading. It has one setting for all languages, so they are replaced
 * in what it renders.
 */
import { ofPage } from './pages.ts';
import type { ThemeWords } from './theme-words.ts';

/** The part of a markdown-it token the rules use. */
interface ThemeToken {
  info: string;
  attrGet: (name: string) => string | null;
  attrSet: (name: string, value: string) => void;
}

export type ThemeRule = (
  tokens: ThemeToken[],
  idx: number,
  options: unknown,
  env: { relativePath?: string },
  self: unknown,
) => string;

const LABEL = 'aria-label';
/** VitePress keeps the id of a heading, `{#rank}`, in the label. */
const PERMALINK = /^Permalink to "(.*?)(?: \{#[^}]*\})?"$/;

function translateLabel(token: ThemeToken, words: ThemeWords): void {
  const heading = PERMALINK.exec(token.attrGet(LABEL) ?? '')?.[1];
  if (heading !== undefined) token.attrSet(LABEL, `${words.permalinkTo} "${heading}"`);
}

/** Does what a rule of VitePress does, in the language of the page; `render` calls that rule. */
type TranslatedRule = (render: () => string, token: ThemeToken, words: ThemeWords) => string;

/** What has a meaning in a page. It is compiled as a Vue template, so braces have one, too. */
const MARKUP = new RegExp('[&<>"{}]', 'g');
const asHtml = (text: string): string => text.replace(MARKUP, (char) => `&#${char.charCodeAt(0)};`);

/** Replaces the first `english` between `before` and `after`. It comes before the text of the page. */
const replacing = (before: string, english: string, after: string, key: keyof ThemeWords): TranslatedRule =>
  (render, _token, words) =>
    render().replace(before + english + after, () => before + asHtml(words[key]) + after);

const TRANSLATED_RULES: Readonly<Record<string, TranslatedRule>> = {
  fence: replacing('title="', 'Copy Code', '"', 'copyCode'),
  container_tip_open: replacing('>', 'TIP', '</p>', 'tip'),
  container_warning_open: replacing('>', 'WARNING', '</p>', 'warning'),
  link_open: (render, token, words) => {
    translateLabel(token, words);
    return render();
  },
};

/** The part of markdown-it the rules are installed on. */
export interface MarkdownLike {
  renderer: { rules: Record<string, ThemeRule | undefined> };
}

/** Puts the texts of the languages, by prefix, around the rules of VitePress. */
export function themeMarkdown(md: MarkdownLike, byPrefix: Readonly<Record<string, ThemeWords>>): void {
  const { rules } = md.renderer;
  for (const [name, translate] of Object.entries(TRANSLATED_RULES)) {
    const next = rules[name];
    if (!next) throw new Error(`VitePress has no Markdown rule "${name}" any more; see theme-markdown.ts`);
    rules[name] = (tokens, idx, options, env, self) => {
      const render = (): string => next(tokens, idx, options, env, self);
      const words = ofPage(byPrefix, env.relativePath ?? '');
      return words ? translate(render, tokens[idx]!, words) : render();
    };
  }
}
