// SPDX-License-Identifier: EPL-2.0
/**
 * Which translated pages need work. It never fails: a translation that is out of date is not
 * a reason to stop a build.
 *
 *   node scripts/i18n-status.mts                  prints the report
 *   node scripts/i18n-status.mts --write-hashes   writes the list for the banner
 *                                                 (theme/stale-pages.ts) and prints one line
 *                                                 for each language
 *
 * A language is reported as soon as it has a folder in `pages/` or a module in `locales/`.
 *
 * Code review: the complexity hook does not analyse .mts files. Revisit if these scripts grow.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_LOCALE_PREFIXES, LOCALE_MODULE_END, LOCALES_FOLDER } from '../.vitepress/locale.ts';
import { englishPages, englishUrl, markdownPages, PAGES_FOLDER } from '../.vitepress/pages.ts';
import { hashSource, parseSourceHash } from '../.vitepress/source-hash.ts';
import { whenRun } from './run.mts';

const SITE = join(import.meta.dirname, '..');
/** In the folder of the site. Not in git. */
export const HASHES_FILE = '.vitepress/i18n-hashes.json';
const WRITE_OPTION = '--write-hashes';

/** Pages of one language, without its prefix. */
export interface LocaleStatus {
  prefix: string;
  missing: string[];
  /** Made from an earlier text of the English page. */
  stale: string[];
  /** Without a `sourceHash`. */
  noHash: string[];
  /** The English page is gone. */
  orphaned: string[];
}

const HEADINGS = {
  missing: 'missing',
  stale: 'out of date',
  noHash: 'without a sourceHash',
  orphaned: 'without an English page',
} as const;
type Kind = keyof typeof HEADINGS;
const KINDS = Object.keys(HEADINGS) as Kind[];

/** What is wrong with the translated page `prefix/page`, or null. */
function problemOf(root: string, prefix: string, page: string): Exclude<Kind, 'missing'> | null {
  const source = join(root, page);
  if (!existsSync(source)) return 'orphaned';
  const hash = parseSourceHash(readFileSync(join(root, prefix, page), 'utf8'));
  if (hash === undefined) return 'noHash';
  return hash === hashSource(source) ? null : 'stale';
}

/**
 * `root` is the folder with the pages; `prefixes` are the folders in it that are languages.
 *
 * Code review: the English pages are listed and hashed again for each language. Revisit if pages
 * or languages grow enough to slow the build.
 */
export function localeStatus(root: string, prefix: string, prefixes: readonly string[]): LocaleStatus {
  const folder = join(root, prefix);
  const own = existsSync(folder) ? markdownPages(folder) : [];
  const status: LocaleStatus = { prefix, missing: [], stale: [], noHash: [], orphaned: [] };
  status.missing = englishPages(root, prefixes).filter((page) => !own.includes(page));
  for (const page of own) {
    const problem = problemOf(root, prefix, page);
    if (problem) status[problem].push(page);
  }
  return status;
}

export function siteStatus(site: string, prefixes: readonly string[]): LocaleStatus[] {
  const root = join(site, PAGES_FOLDER);
  const exists = (prefix: string): boolean =>
    existsSync(join(root, prefix)) || existsSync(join(site, LOCALES_FOLDER, prefix + LOCALE_MODULE_END));
  return prefixes.filter(exists).map((prefix) => localeStatus(root, prefix, prefixes));
}

/** The pages that are out of date, with the address of the English page. */
export function stalePages(statuses: readonly LocaleStatus[]): Record<string, string> {
  return Object.fromEntries(
    statuses.flatMap(({ prefix, stale }) => stale.map((page) => [`${prefix}/${page}`, englishUrl(page)])),
  );
}

function report(status: LocaleStatus): string {
  const lines = KINDS.flatMap((kind) => [
    `  ${HEADINGS[kind]}: ${status[kind].length}`,
    ...status[kind].map((page) => `    - ${page}`),
  ]);
  return [`${status.prefix}:`, ...lines].join('\n');
}

/** The numbers of the report in one line, for the log of a build. */
const summary = (status: LocaleStatus): string =>
  `i18n-status: ${status.prefix}: ${KINDS.map((kind) => `${HEADINGS[kind]} ${status[kind].length}`).join(', ')}`;

export function main(
  args: readonly string[] = process.argv.slice(2),
  site: string = SITE,
  prefixes: readonly string[] = ALL_LOCALE_PREFIXES,
): void {
  const statuses = siteStatus(site, prefixes);
  if (args.includes(WRITE_OPTION)) {
    writeFileSync(join(site, HASHES_FILE), `${JSON.stringify(stalePages(statuses), null, 2)}\n`);
    for (const status of statuses) console.log(summary(status));
  } else {
    console.log(statuses.map(report).join('\n') || 'There are no translations yet.');
  }
}

whenRun(import.meta, main);
