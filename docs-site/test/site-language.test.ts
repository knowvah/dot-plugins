/**
 * The site with a language, as `config.ts` builds it once one is registered. In a file of its
 * own, because VitePress keeps the first Markdown renderer that it makes.
 */
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { createMarkdownRenderer } from 'vitepress';
import { describe, expect, it } from 'vitest';
import { siteConfig } from '../.vitepress/site-config.ts';
import { lookOf } from '../.vitepress/theme-source.ts';
import { FIXTURES, withTempDir } from './helpers/files.ts';
import { XX_LOCALE } from './helpers/locale.ts';

describe('a site with a language', () => {
  const look = lookOf({ installed: false, warning: '' });
  /** `es` is a language that the site may have; its pages are the Spanish ones here. */
  const withPages = (use: (pagesRoot: string) => unknown): Promise<void> =>
    withTempDir((dir) => {
      cpSync(join(FIXTURES, 'site/guide'), join(dir, 'guide'), { recursive: true });
      return use(dir);
    });

  it('is not built when the language lacks a page', () =>
    withPages((dir) => {
      expect(() => siteConfig({ es: XX_LOCALE }, look, dir)).toThrow('"es" does not have 2 of 2 pages');
    }));

  it('has it in the menus, the search, the components and the text of its pages', () =>
    withPages(async (dir) => {
      cpSync(join(dir, 'guide'), join(dir, 'es/guide'), { recursive: true });
      const site = siteConfig({ es: XX_LOCALE }, look, dir);
      expect(Object.keys(site.locales!)).toEqual(['root', 'es']);
      expect(Object.keys(site.themeConfig!.componentsByLang!)).toEqual(['xx-XX']);
      expect(site.themeConfig!.search).toMatchObject({
        options: { locales: { es: { translations: { button: { buttonText: 'xx search' } } } } },
      });

      const md = await createMarkdownRenderer('.', site.markdown);
      const page = '::: tip\nx\n:::\n\n```graphviz\ndigraph { hub }\n```\n';
      const spanish = md.render(page, { relativePath: 'es/page.md' });
      expect(spanish).toContain('>xx tip</p>');
      expect(spanish).toContain('<title>xx hub</title>');
      const english = md.render(page, { relativePath: 'page.md' });
      expect(english).toContain('>TIP</p>');
      expect(english).toContain('<title>hub</title>');
    }));
});
