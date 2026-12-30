// SPDX-License-Identifier: EPL-2.0
/**
 * What a language of the site is. Types and data only: a language module imports from
 * here with `import type`, and Node loads that module as it is.
 */
import type { SampleWords } from './sample-words.ts';
import type { ThemeWords } from './theme-words.ts';
import type { ComponentStrings } from './theme/strings.ts';

/** The labels of the pages in the navigation. */
export interface NavLabels {
  home: string;
  gettingStarted: string;
  chooseAPlugin: string;
  examples: string;
}

/** A language: the default export of `.vitepress/locales/<prefix>.ts`. */
export interface DocsLocale {
  /** In the language itself, for the language menu: `Español`. */
  label: string;
  /** For `<html lang>`: `es-ES`. */
  lang: string;
  /** What the site is, for search engines. */
  description: string;
  ui: NavLabels;
  /** The texts of the site's own components. */
  components: ComponentStrings;
  /** The texts of VitePress itself. */
  vitepress: ThemeWords;
  /** The words in the graphs on the pages. */
  samples: SampleWords;
}

/** In the folder of the site: the modules of the languages, `<prefix>.ts`. */
export const LOCALES_FOLDER = '.vitepress/locales';
export const LOCALE_MODULE_END = '.ts';

/**
 * The folders that a translation may have, whether it is registered or not. The search for
 * the English pages skips them, and the site leaves out those that are not registered
 * (`unregistered` in locale-config.ts), so a language that is not finished does no harm. They
 * are the languages of dot-engine's documentation; a test compares the two lists.
 */
export const ALL_LOCALE_PREFIXES = [
  'cs', 'da', 'de', 'es', 'et', 'fi', 'fr', 'hu', 'is', 'it', 'ja', 'ko',
  'nl', 'no', 'pl', 'pt-br', 'ro', 'ru', 'sk', 'sv', 'tr', 'zh-cn', 'zh-tw',
] as const;
