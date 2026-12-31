// SPDX-License-Identifier: EPL-2.0
/** What VitePress and the site's components take from the languages. */
import type { DefaultTheme, LocaleConfig } from 'vitepress';
import { EN, navFor, sidebarFor } from './i18n.ts';
import { ALL_LOCALE_PREFIXES, type DocsLocale, type NavLabels } from './locale.ts';
import { themeTexts } from './theme-words.ts';

export type Locales = Readonly<Record<string, DocsLocale>>;
type SiteLocales = LocaleConfig<DefaultTheme.Config>;

const menus = (prefix: string, ui: NavLabels): DefaultTheme.Config => ({
  nav: navFor(prefix, ui),
  sidebar: sidebarFor(prefix, ui),
});

/** The `locales` of the configuration: English at the root, and the others below their prefix. */
export function localesConfig(locales: Locales): SiteLocales {
  const translations = Object.entries(locales).map(
    ([prefix, { label, lang, description, ui, vitepress }]): [string, SiteLocales[string]] => [
      prefix,
      { label, lang, description, themeConfig: { ...themeTexts(vitepress), ...menus(`/${prefix}`, ui) } },
    ],
  );
  return {
    root: { label: 'English', lang: 'en-US', themeConfig: menus('', EN) },
    ...Object.fromEntries(translations),
  };
}

/**
 * The pages of the languages without a module, for `srcExclude`. VitePress would build them
 * otherwise, with English menus, and find them in the English search.
 */
export const unregistered = (locales: Locales): string[] =>
  ALL_LOCALE_PREFIXES.filter((prefix) => !Object.hasOwn(locales, prefix)).map((prefix) => `${prefix}/**`);

/** One field of every language, by prefix. */
export function byPrefix<K extends keyof DocsLocale>(locales: Locales, key: K): Record<string, DocsLocale[K]> {
  return Object.fromEntries(Object.entries(locales).map(([prefix, locale]) => [prefix, locale[key]]));
}

/** The texts of the components by `lang`; without English, which the components have themselves. */
export const componentsByLang = (locales: Locales): Record<string, DocsLocale['components']> =>
  Object.fromEntries(Object.values(locales).map(({ lang, components }) => [lang, components]));
