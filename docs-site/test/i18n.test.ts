// SPDX-License-Identifier: EPL-2.0
/** Which languages the site has, and which pages each must have. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assertLocaleComplete, EN, loadLocales, LOCALES, navFor, sidebarFor } from '../.vitepress/i18n.ts';
import { ALL_LOCALE_PREFIXES } from '../.vitepress/locale.ts';
import { englishPages, englishUrl, markdownPages, ofPage } from '../.vitepress/pages.ts';
import { EN_COMPONENTS, pickStrings } from '../.vitepress/theme/strings.ts';
import { FIXTURES, readRepoJson, withTempDir } from './helpers/files.ts';
import { missingTexts, XX_LOCALE } from './helpers/locale.ts';

const SITE_FIXTURE = join(FIXTURES, 'site');
const ENGLISH = ['guide/api.md', 'guide/overview.md', 'index.md'];

describe('the languages', () => {
  it('may be those of the documentation of dot-engine', () => {
    const { docsLocales } = readRepoJson('packages/language/data/dot-table.json') as { docsLocales: string[] };
    expect([...ALL_LOCALE_PREFIXES]).toEqual(docsLocales);
  });

  it('are read from the modules in a folder, in the order of the alphabet', async () => {
    const locales = await loadLocales(join(FIXTURES, 'locales'), ['xx', 'aa']);
    expect(Object.keys(locales)).toEqual(['aa', 'xx']);
    expect(locales.xx).toMatchObject({ label: 'Xish', lang: 'xx-XX' });
  });

  it('are none without modules or without the folder', async () => {
    expect(await loadLocales(SITE_FIXTURE)).toEqual({});
    expect(await loadLocales(join(FIXTURES, 'no-such-folder'))).toEqual({});
  });

  it('are only ones that the site may have', async () => {
    await expect(loadLocales(join(FIXTURES, 'locales'))).rejects.toThrow(
      '.vitepress/locales/aa.ts: "aa" is not in ALL_LOCALE_PREFIXES',
    );
  });

  it('are the default export of their module', async () => {
    await expect(loadLocales(join(FIXTURES, 'bad-locales'), ['xx'])).rejects.toThrow(
      '.vitepress/locales/xx.ts has no default export',
    );
  });

  it('have every text', () => {
    // The type check finds a missing one only in a module that says `satisfies DocsLocale`.
    expect(Object.entries(LOCALES).flatMap(([prefix, locale]) => missingTexts(locale, XX_LOCALE, `${prefix}.`))).toEqual([]);
    expect(missingTexts(XX_LOCALE)).toEqual([]);
    const { samples, ...others } = XX_LOCALE;
    expect(missingTexts({ ...others, samples: { ...samples, hub: '' }, ui: { home: 'Hoxe' } })).toEqual([
      'ui.gettingStarted', 'ui.chooseAPlugin', 'ui.examples', 'samples.hub',
    ]);
  });
});

describe('the pages', () => {
  it('are the Markdown files, without hidden folders, `public/` and the skipped folders', () => {
    expect(markdownPages(SITE_FIXTURE, ['xx', 'yy'])).toEqual(ENGLISH);
    expect(markdownPages(join(SITE_FIXTURE, 'xx'))).toEqual(ENGLISH);
  });

  it('are skipped by folder at the top only', () => {
    expect(markdownPages(SITE_FIXTURE, ['guide', 'yy'])).toEqual([
      'index.md', 'xx/guide/api.md', 'xx/guide/overview.md', 'xx/index.md',
    ]);
  });

  it.each([
    ['index.md', '/'],
    ['guide/index.md', '/guide/'],
    ['guide/api.md', '/guide/api'],
  ])('%s has the address %s', (page, url) => {
    expect(englishUrl(page)).toBe(url);
  });

  it('are in the language of their first folder', () => {
    expect(ofPage({ xx: 1 }, 'xx/guide/api.md')).toBe(1);
    expect(ofPage({ xx: 1 }, 'guide/api.md')).toBeUndefined();
    expect(ofPage({ xx: 1 }, 'constructor/api.md')).toBeUndefined();
    expect(ofPage({ xx: 1 }, '')).toBeUndefined();
  });
});

describe('assertLocaleComplete', () => {
  const localeDirs = ['xx', 'yy'];

  it('accepts a language with every page', () => {
    expect(assertLocaleComplete(SITE_FIXTURE, 'xx', localeDirs)).toBeUndefined();
  });

  it('lists the pages that a language does not have', () => {
    expect(() => assertLocaleComplete(SITE_FIXTURE, 'yy', localeDirs)).toThrow(
      /"yy".* 2 of 3 pages:\n {2}pages\/yy\/guide\/api\.md\n {2}pages\/yy\/guide\/overview\.md\n/,
    );
  });

  it('skips the folders of all languages, and only those, unless told otherwise', () =>
    withTempDir((dir) => {
      for (const folder of ['', 'es', 'fr', 'xx']) {
        mkdirSync(join(dir, folder), { recursive: true });
        writeFileSync(join(dir, folder, 'index.md'), '# Page\n');
      }
      expect(englishPages(dir)).toEqual(['index.md', 'xx/index.md']);
      expect(() => assertLocaleComplete(dir, 'es')).toThrow(/ 1 of 2 pages:\n {2}pages\/es\/xx\/index\.md\n/);
    }));
});

describe('the navigation', () => {
  const ui = { ...EN, examples: 'Exemplex' };

  it('of a language stays in that language', () => {
    const links = [...navFor('/xx', ui), ...sidebarFor('/xx', ui)];
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter(({ link }) => !link.startsWith('/xx/'))).toEqual([]);
    expect(links).toContainEqual({ text: 'Exemplex', link: '/xx/examples' });
  });

  it('in English has no prefix', () => {
    expect(navFor('', EN)).toEqual([
      { text: 'Home', link: '/' },
      { text: 'Getting started', link: '/getting-started' },
      { text: 'Choose a plugin', link: '/choose-a-plugin' },
      { text: 'Examples', link: '/examples' },
    ]);
    expect(sidebarFor('', EN)).toEqual([
      { text: 'Getting started', link: '/getting-started' },
      { text: 'Choose a plugin', link: '/choose-a-plugin' },
      { text: 'Examples', link: '/examples' },
    ]);
  });
});

describe('pickStrings', () => {
  const xx = { ...EN_COMPONENTS, reset: 'Rexet' };

  it('gives the texts of a language', () => {
    expect(pickStrings('xx-XX', { 'xx-XX': xx }).reset).toBe('Rexet');
  });

  it('gives the English ones for a language that it does not know', () => {
    expect(pickStrings('en-US', { 'xx-XX': xx })).toBe(EN_COMPONENTS);
    expect(pickStrings('xx-XX', undefined)).toBe(EN_COMPONENTS);
  });
});
