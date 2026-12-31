// SPDX-License-Identifier: EPL-2.0
/** The configuration of the site, with VitePress's real Markdown renderer. */
import { createMarkdownRenderer } from 'vitepress';
import { describe, expect, it } from 'vitest';
import config from '../.vitepress/config.ts';
import { LOCALES } from '../.vitepress/i18n.ts';
import { ALL_LOCALE_PREFIXES } from '../.vitepress/locale.ts';
import { byPrefix, componentsByLang, localesConfig, unregistered } from '../.vitepress/locale-config.ts';
import { installedTheme, lookOf, THEME_CSS } from '../.vitepress/theme-source.ts';
import { XX_LOCALE } from './helpers/locale.ts';
import { XX_WORDS } from './helpers/theme-words.ts';

const GRAPH = 'digraph { a -> b }';

describe('the configuration', () => {
  it('serves the site from the root of its domain', () => {
    expect(config.base).toBe('/');
  });

  it('has English and the registered languages', () => {
    expect(Object.keys(config.locales!)).toEqual(['root', ...Object.keys(LOCALES)]);
    expect(Object.keys(config.themeConfig!.componentsByLang!)).toEqual(Object.values(LOCALES).map(({ lang }) => lang));
  });

  it('fails the build on a link to a page that does not exist', () => {
    expect(config.ignoreDeadLinks).toBeUndefined();
  });

  it('takes its look from the theme that is installed', () => {
    const look = lookOf(installedTheme({}));
    expect(config.vite!.resolve!.alias).toEqual(look.alias);
    expect(config.themeConfig!.logo).toBe(look.logo);
    expect(config.head).toEqual(look.head);
  });
});

describe('a language', () => {
  const locales = { xx: XX_LOCALE };

  it('has its own menus and its own texts of VitePress', () => {
    expect(localesConfig(locales)).toMatchObject({
      root: { label: 'English', lang: 'en-US', themeConfig: { nav: [{ link: '/' }, { link: '/getting-started' }, { link: '/choose-a-plugin' }, { link: '/examples' }] } },
      xx: {
        label: 'Xish',
        lang: 'xx-XX',
        description: 'Dxagrams.',
        themeConfig: {
          nav: [
            { text: 'Hoxe', link: '/xx/' },
            { text: 'Stxrt', link: '/xx/getting-started' },
            { text: 'Choxe', link: '/xx/choose-a-plugin' },
            { text: 'Exemplex', link: '/xx/examples' },
          ],
          sidebar: [
            { text: 'Stxrt', link: '/xx/getting-started' },
            { text: 'Choxe', link: '/xx/choose-a-plugin' },
            { text: 'Exemplex', link: '/xx/examples' },
          ],
          docFooter: { next: 'xx nextPage' },
        },
      },
    });
  });

  it('gives the components their texts, and the Markdown rules theirs', () => {
    expect(componentsByLang(locales)).toEqual({ 'xx-XX': XX_LOCALE.components });
    expect(byPrefix(locales, 'vitepress')).toEqual({ xx: XX_WORDS });
  });

  it('that is not registered is left out of the site', () => {
    expect(unregistered({})).toEqual(ALL_LOCALE_PREFIXES.map((prefix) => `${prefix}/**`));
    expect(unregistered({ es: XX_LOCALE })).not.toContain('es/**');
    expect(config.srcExclude).toEqual(unregistered(LOCALES));
  });
});

describe('the look', () => {
  it('is that of the theme, with its logo', () => {
    const look = lookOf({ installed: true, css: '/theme.css' });
    expect(look.alias).toEqual({ [THEME_CSS]: '/theme.css' });
    expect(look.warnings).toEqual([]);
    expect(look.logo).toBe('/knowvah_logo.svg');
    expect(look.head).toEqual([['link', { rel: 'icon', type: 'image/svg+xml', href: '/knowvah_logo.svg' }]]);
  });

  it('is plain without the theme, and asks for no file that is not there', () => {
    const look = lookOf({ installed: false, warning: 'no theme' });
    expect(look.warnings).toEqual(['no theme']);
    expect(look.alias[THEME_CSS]).toMatch(/\/theme\/plain\.css$/);
    expect(look.logo).toBeUndefined();
    expect(look.head).toEqual([]);
  });
});

describe('a DOT block', async () => {
  const md = await createMarkdownRenderer('.', config.markdown);
  const render = (info: string): string => md.render(`\`\`\`${info}\n${GRAPH}\n\`\`\`\n`, { relativePath: 'page.md' });

  it('is a drawing when it says graphviz', () => {
    const html = render('graphviz engine=neato');
    expect(html).toContain('<div class="dot-diagram"><svg');
    expect(html).toContain('<title>a&#45;&gt;b</title>');
    expect(html).toContain('stroke="currentColor"');
  });

  it('fails the build when it cannot be drawn', () => {
    const broken = '```graphviz\ndigraph { a -> }\n```\n';
    expect(() => md.render(broken, { relativePath: 'page.md' })).toThrow('[dot-core]');
    expect(() => render('graphviz engine=bogus')).toThrow('bogus');
  });

  it('is a live sample when it says so', () => {
    expect(render('dot sample engine=circo')).toBe(
      `<DotSample source="${encodeURIComponent(GRAPH)}" engine="circo"></DotSample>\n`,
    );
  });

  it('is highlighted source otherwise', () => {
    const html = render('dot');
    expect(html).toContain('class="language-dot');
    expect(html).toMatch(/<span style="--shiki-light:#\w+;--shiki-dark:#\w+;?">digraph<\/span>/);
    expect(html).not.toContain('<svg');
  });
});
