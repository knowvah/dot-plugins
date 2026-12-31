// SPDX-License-Identifier: EPL-2.0
/**
 * The languages of the site. English is at the root; every other language is below its
 * prefix, `/es/…`.
 *
 * A language is one module, `.vitepress/locales/<prefix>.ts`, and is registered when that
 * file exists. Nothing here or in `config.ts` lists the languages.
 *
 * The modules are found with `readdirSync` and `import()`, not with `import.meta.glob`. Vite
 * bundles a configuration with plain esbuild and runs it in Node; its plugins, which give
 * `import.meta.glob` its meaning, are not there, and the call fails with "glob is not a
 * function". Node loads the modules itself and only removes their types, so they hold data
 * and import types only.
 *
 * This reads files, so the theme must not import it: see `theme/strings.ts`.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ALL_LOCALE_PREFIXES, LOCALE_MODULE_END, LOCALES_FOLDER, type DocsLocale, type NavLabels } from './locale.ts';
import { englishPages, PAGES_FOLDER } from './pages.ts';

/**
 * The languages with a module in `folder`, by prefix, in the order of the language menu. Throws
 * for a module that is not one of `allowed`: its pages would count as English ones.
 */
export async function loadLocales(
  folder: string,
  allowed: readonly string[] = ALL_LOCALE_PREFIXES,
): Promise<Record<string, DocsLocale>> {
  const files = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith(LOCALE_MODULE_END)).sort() : [];
  const load = async (file: string): Promise<[string, DocsLocale]> => {
    const prefix = file.slice(0, -LOCALE_MODULE_END.length);
    if (!allowed.includes(prefix)) {
      throw new Error(`${LOCALES_FOLDER}/${file}: "${prefix}" is not in ALL_LOCALE_PREFIXES, see .vitepress/locale.ts`);
    }
    const module = (await import(/* @vite-ignore */ pathToFileURL(join(folder, file)).href)) as { default?: DocsLocale };
    if (!module.default) throw new Error(`${LOCALES_FOLDER}/${file} has no default export`);
    return [prefix, module.default];
  };
  return Object.fromEntries(await Promise.all(files.map(load)));
}

export const LOCALES: Readonly<Record<string, DocsLocale>> = await loadLocales(
  join(import.meta.dirname, '..', LOCALES_FOLDER),
);

/**
 * Fails the build when a language lacks a page. VitePress would not notice: the build passes,
 * and the language menu leads to a page that does not exist. So a new English page makes every
 * registered language incomplete, on purpose.
 */
export function assertLocaleComplete(
  root: string,
  prefix: string,
  localeDirs: readonly string[] = ALL_LOCALE_PREFIXES,
): void {
  const pages = englishPages(root, localeDirs);
  const missing = pages.filter((page) => !existsSync(join(root, prefix, page)));
  if (missing.length === 0) return;
  throw new Error(
    `The language "${prefix}" does not have ${missing.length} of ${pages.length} pages:\n` +
      missing.map((page) => `  ${PAGES_FOLDER}/${prefix}/${page}\n`).join('') +
      `Translate them, or remove ${LOCALES_FOLDER}/${prefix}${LOCALE_MODULE_END} until they exist: ` +
      'the language menu would lead to pages that are not there.',
  );
}

/** The English labels. */
export const EN: NavLabels = {
  home: 'Home',
  gettingStarted: 'Getting started',
  chooseAPlugin: 'Choose a plugin',
  examples: 'Examples',
};

interface SitePage {
  label: keyof NavLabels;
  link: string;
  /** Where it is listed. */
  in: readonly ('nav' | 'sidebar')[];
}

/** The pages that are listed. A new page needs an entry here and its label in `NavLabels`. */
const PAGES: readonly SitePage[] = [
  { label: 'home', link: '/', in: ['nav'] },
  { label: 'gettingStarted', link: '/getting-started', in: ['nav', 'sidebar'] },
  { label: 'chooseAPlugin', link: '/choose-a-plugin', in: ['nav', 'sidebar'] },
  { label: 'examples', link: '/examples', in: ['nav', 'sidebar'] },
];

export interface NavLink {
  text: string;
  link: string;
}

/** VitePress does not put the prefix of a language (`/es`, or nothing for English) before a link. */
function linksIn(place: 'nav' | 'sidebar', prefix: string, ui: NavLabels): NavLink[] {
  return PAGES.filter((page) => page.in.includes(place)).map(({ label, link }) => ({
    text: ui[label],
    link: prefix + link,
  }));
}

export const navFor = (prefix: string, ui: NavLabels): NavLink[] => linksIn('nav', prefix, ui);
export const sidebarFor = (prefix: string, ui: NavLabels): NavLink[] => linksIn('sidebar', prefix, ui);
