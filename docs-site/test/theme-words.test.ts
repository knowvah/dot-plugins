// SPDX-License-Identifier: EPL-2.0
/** The texts that VitePress writes itself, such as "Next page", in the language of the page. */
import { createMarkdownRenderer } from 'vitepress';
import { describe, expect, it } from 'vitest';
import { themeMarkdown, type MarkdownLike } from '../.vitepress/theme-markdown.ts';
import { searchTexts, themeTexts } from '../.vitepress/theme-words.ts';
import { XX_WORDS } from './helpers/theme-words.ts';

const BY_PREFIX = { xx: XX_WORDS };

/** Every text in an object, at any depth. */
const textsIn = (value: unknown): string[] =>
  typeof value === 'object' && value !== null ? Object.values(value).flatMap(textsIn) : [String(value)];

/** The texts of the search window. */
const MODAL = {
  displayDetails: 'xx showDetails',
  resetButtonTitle: 'xx resetSearch',
  backButtonTitle: 'xx closeSearch',
  noResultsText: 'xx noResults',
  footer: {
    selectText: 'xx toSelect',
    selectKeyAriaLabel: 'xx enterKey',
    navigateText: 'xx toNavigate',
    navigateUpKeyAriaLabel: 'xx upKey',
    navigateDownKeyAriaLabel: 'xx downKey',
    closeText: 'xx toClose',
    closeKeyAriaLabel: 'xx escapeKey',
  },
};

describe('the texts in the configuration', () => {
  it('say what the reader sees', () => {
    expect(themeTexts(XX_WORDS)).toEqual({
      docFooter: { prev: 'xx previousPage', next: 'xx nextPage' },
      outline: { label: 'xx onThisPage' },
      darkModeSwitchLabel: 'xx appearance',
      lightModeSwitchTitle: 'xx toLight',
      darkModeSwitchTitle: 'xx toDark',
      sidebarMenuLabel: 'xx menu',
      returnToTopLabel: 'xx toTop',
      langMenuLabel: 'xx changeLanguage',
      skipToContentLabel: 'xx skipToContent',
      notFound: { title: 'xx notFoundTitle', quote: 'xx notFoundText', linkText: 'xx home', linkLabel: 'xx home' },
    });
    const button = { buttonText: 'xx search', buttonAriaLabel: 'xx search' };
    expect(searchTexts(BY_PREFIX)).toEqual({ xx: { translations: { button, modal: MODAL } } });
  });

  it('are none without languages', () => {
    expect(searchTexts({})).toEqual({});
  });

  it('are all used, there or in a page', () => {
    const inPages = [XX_WORDS.copyCode, XX_WORDS.tip, XX_WORDS.warning, XX_WORDS.permalinkTo];
    const used = new Set([...textsIn(themeTexts(XX_WORDS)), ...textsIn(searchTexts(BY_PREFIX)), ...inPages]);
    expect([...used].sort()).toEqual(Object.values(XX_WORDS).sort());
  });
});

describe('the texts within a page', async () => {
  // The real renderer of VitePress, so that an upgrade that changes a text is noticed.
  const md = await createMarkdownRenderer('.');
  themeMarkdown(md as unknown as MarkdownLike, BY_PREFIX);
  const render = (source: string, relativePath: string): string => md.render(source, { relativePath });

  it.each([
    ['the button of a code block', '```txt\nx\n```', 'title="xx copyCode"', 'title="Copy Code"'],
    ['the title of a tip', '::: tip\nx\n:::', '>xx tip</p>', '>TIP</p>'],
    ['the title of a warning', '::: warning\nx\n:::', '>xx warning</p>', '>WARNING</p>'],
    [
      'the label of the link to a heading', '## Rank {#rank}',
      'aria-label="xx permalinkTo &quot;Rank&quot;"', 'aria-label="Permalink to &quot;Rank {#rank}&quot;"',
    ],
  ])('are replaced in %s, and stay in English pages', (_what, source, translated, english) => {
    expect(render(source, 'xx/page.md')).toContain(translated);
    expect(render(source, 'xx/page.md')).not.toContain(english);
    expect(render(source, 'page.md')).toContain(english);
  });

  it('cannot break the page', () => {
    const rules: MarkdownLike['renderer']['rules'] = {
      fence: () => '<button title="Copy Code">', container_tip_open: () => '<p>TIP</p>',
      container_warning_open: () => '', link_open: () => '',
    };
    const words = { ...XX_WORDS, copyCode: '"Copy" {{ it }}', tip: 'a < b & c' };
    themeMarkdown({ renderer: { rules } }, { xx: words });
    const htmlOf = (rule: string): string =>
      rules[rule]!([{ info: '', attrGet: () => null, attrSet: () => {} }], 0, {}, { relativePath: 'xx/page.md' }, {});
    expect(htmlOf('fence')).toBe('<button title="&#34;Copy&#34; &#123;&#123; it &#125;&#125;">');
    expect(htmlOf('container_tip_open')).toBe('<p>a &#60; b &#38; c</p>');
  });

  it('leave a title that the author wrote', () => {
    expect(render('::: tip Read this\nx\n:::', 'xx/page.md')).toContain('>Read this</p>');
  });

  it('leave the text of the page', () => {
    const html = render('Copy Code\n\n```txt\ntitle=Copy Code WARNING\n```', 'xx/page.md');
    expect(html).toContain('<p>Copy Code</p>');
    expect(html).toContain('title=Copy Code WARNING');
  });

  it('leave a link that is not to a heading', () => {
    expect(render('[a](https://example.com)', 'xx/page.md')).not.toContain('aria-label');
  });
});

describe('a VitePress without one of the rules', () => {
  it('fails the build and names the rule', () => {
    const rule = (): string => '';
    const rules = { fence: rule, container_tip_open: rule, link_open: rule };
    expect(() => themeMarkdown({ renderer: { rules } }, BY_PREFIX)).toThrow('"container_warning_open"');
  });
});
