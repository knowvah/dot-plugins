// SPDX-License-Identifier: EPL-2.0
/**
 * The translated pages that are out of date, with the address of the English page:
 * `{ "es/examples.md": "/examples" }`. `scripts/i18n-status.mts --write-hashes` writes the
 * file before each build. The glob keeps the site working when it is not there.
 */
type PageList = Readonly<Record<string, string>>;

/** Vite's glob import, for the theme only: in a file that Node runs there is none. */
interface ViteMeta extends ImportMeta {
  glob<T>(pattern: string, options: { eager: true; import: 'default' }): Record<string, T>;
}

/** The list in the one file that the glob names, if it is there. */
export const listIn = (files: Readonly<Record<string, PageList>>): PageList => Object.values(files)[0] ?? {};

// Vite reads this call before it runs, so the path has to stand here as text. It is
// `HASHES_FILE` of the script; a test compares the two.
export const STALE_PAGES: PageList = listIn(
  (import.meta as ViteMeta).glob<PageList>('../i18n-hashes.json', { eager: true, import: 'default' }),
);
