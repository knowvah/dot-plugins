// SPDX-License-Identifier: EPL-2.0
/** The pages of the site, as files. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_LOCALE_PREFIXES } from './locale.ts';

/** In the folder of the site: the English pages, and a folder for each language. */
export const PAGES_FOLDER = 'pages';
export const PAGES_ROOT = join(import.meta.dirname, '..', PAGES_FOLDER);

const PAGE_END = '.md';
/** In the folder of the pages: files that are served as they are, not pages. */
export const PUBLIC_FOLDER = 'public';

/**
 * Every page below `root`: its path from there, sorted. Without hidden folders, `public/`,
 * and the folders directly in `root` that `skipFolders` names.
 */
export function markdownPages(root: string, skipFolders: readonly string[] = []): string[] {
  const pages: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = folder + entry.name;
      if (!entry.isDirectory()) {
        if (path.endsWith(PAGE_END)) pages.push(path);
      } else if (!entry.name.startsWith('.') && entry.name !== PUBLIC_FOLDER && !skipFolders.includes(path)) {
        walk(`${path}/`);
      }
    }
  };
  walk('');
  return pages.sort();
}

export function englishPages(root: string, localeDirs: readonly string[] = ALL_LOCALE_PREFIXES): string[] {
  return markdownPages(root, localeDirs);
}

/**
 * What the languages, by prefix, have for a page. The first folder of a translated page is its
 * language; an English page has none.
 */
export function ofPage<T>(byPrefix: Readonly<Record<string, T>>, page: string): T | undefined {
  const [folder = ''] = page.split('/');
  return Object.hasOwn(byPrefix, folder) ? byPrefix[folder] : undefined;
}

/** The address of an English page: `guide/index.md` is `/guide/`. */
export function englishUrl(page: string): string {
  return `/${page.slice(0, -PAGE_END.length).replace(/(^|\/)index$/, '$1')}`;
}
