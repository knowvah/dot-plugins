// SPDX-License-Identifier: EPL-2.0
/**
 * The texts of VitePress itself. It writes them in English unless the configuration of the
 * site has others: `themeTexts` and `searchTexts` put them there, and `themeMarkdown`
 * (theme-markdown.ts) those that VitePress writes into the text of a page. Each language has
 * its own in its module, .vitepress/locales/<prefix>.ts.
 */
import type { DefaultTheme } from 'vitepress';

export interface ThemeWords {
  /** Above the links at the foot of a page. */
  previousPage: string;
  nextPage: string;
  /** Above the list of headings. */
  onThisPage: string;
  /** Beside the switch between the light and the dark theme, on a small screen. */
  appearance: string;
  toLight: string;
  toDark: string;
  /** The button for the sidebar, on a small screen. */
  menu: string;
  toTop: string;
  changeLanguage: string;
  /** For the keyboard and screen readers. */
  skipToContent: string;
  search: string;
  showDetails: string;
  resetSearch: string;
  closeSearch: string;
  /** Before what the reader has searched for, in quotes. */
  noResults: string;
  /** What a key does in the search box; stands after the key. */
  toSelect: string;
  toNavigate: string;
  toClose: string;
  /** Names of keys, for screen readers. */
  enterKey: string;
  upKey: string;
  downKey: string;
  escapeKey: string;
  notFoundTitle: string;
  notFoundText: string;
  home: string;
  /** On the button of a code block. */
  copyCode: string;
  /** The titles of `::: tip` and `::: warning`. */
  tip: string;
  warning: string;
  /** Before the text of a heading, in quotes; for screen readers. */
  permalinkTo: string;
}

/** The part of a language's `themeConfig` that holds texts. */
export function themeTexts(words: ThemeWords): DefaultTheme.Config {
  return {
    docFooter: { prev: words.previousPage, next: words.nextPage },
    outline: { label: words.onThisPage },
    darkModeSwitchLabel: words.appearance,
    lightModeSwitchTitle: words.toLight,
    darkModeSwitchTitle: words.toDark,
    sidebarMenuLabel: words.menu,
    returnToTopLabel: words.toTop,
    langMenuLabel: words.changeLanguage,
    skipToContentLabel: words.skipToContent,
    notFound: {
      title: words.notFoundTitle,
      quote: words.notFoundText,
      linkText: words.home,
      linkLabel: words.home,
    },
  };
}

/** The texts of the search in each language, by prefix. VitePress takes them in one place. */
export function searchTexts(byPrefix: Readonly<Record<string, ThemeWords>>): Record<string, SearchTexts> {
  return Object.fromEntries(Object.entries(byPrefix).map(([prefix, words]) => [prefix, searchTextsOf(words)]));
}

type SearchTexts = NonNullable<DefaultTheme.LocalSearchOptions['locales']>[string];

function searchTextsOf(words: ThemeWords): SearchTexts {
  return {
    translations: {
      button: { buttonText: words.search, buttonAriaLabel: words.search },
      modal: {
        displayDetails: words.showDetails,
        resetButtonTitle: words.resetSearch,
        backButtonTitle: words.closeSearch,
        noResultsText: words.noResults,
        footer: {
          selectText: words.toSelect,
          selectKeyAriaLabel: words.enterKey,
          navigateText: words.toNavigate,
          navigateUpKeyAriaLabel: words.upKey,
          navigateDownKeyAriaLabel: words.downKey,
          closeText: words.toClose,
          closeKeyAriaLabel: words.escapeKey,
        },
      },
    },
  };
}
