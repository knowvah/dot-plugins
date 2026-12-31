// SPDX-License-Identifier: EPL-2.0
/** The configuration of the site, from its languages and its look. Apart from `config.ts` so that a test can give it a language. */
import { withDot } from '@knowvah/vitepress-plugin-dot';
import { defineConfigWithTheme, type UserConfig } from 'vitepress';
import { dotLang } from './dot-grammar.ts';
import { assertLocaleComplete } from './i18n.ts';
import { byPrefix, componentsByLang, localesConfig, unregistered, type Locales } from './locale-config.ts';
import { PAGES_FOLDER, PAGES_ROOT } from './pages.ts';
import { DRAWN_LANGUAGE, sampleMarkdown, type MarkdownLike as SampleMarkdown } from './sample-fence.ts';
import { translateForPage } from './sample-texts.ts';
import { themeMarkdown, type MarkdownLike as ThemeMarkdown } from './theme-markdown.ts';
import type { Look } from './theme-source.ts';
import { searchTexts } from './theme-words.ts';
import type { SiteThemeConfig } from './theme/strings.ts';

const REPOSITORY = 'https://github.com/knowvah/dot-plugins';

/** Throws when a language lacks a page; `pagesRoot` is the folder with the pages. */
export function siteConfig(locales: Locales, look: Look, pagesRoot: string = PAGES_ROOT): UserConfig<SiteThemeConfig> {
  for (const prefix of Object.keys(locales)) assertLocaleComplete(pagesRoot, prefix);

  const config = defineConfigWithTheme<SiteThemeConfig>({
    // The site is at the root of its own domain, dot-plugins.knowvah.com. With another base
    // every link to a script or a style would be wrong there.
    base: '/',
    srcDir: PAGES_FOLDER,
    srcExclude: unregistered(locales),
    title: 'DOT plugins',
    description: 'Graphviz DOT drawings in your editor, your documentation and your web pages.',
    cleanUrls: true,
    // One file with the navigation of all languages, not a copy in each page. With 24
    // languages the site would otherwise come near the size limit of GitHub Pages.
    metaChunk: true,
    head: look.head,
    locales: localesConfig(locales),
    themeConfig: {
      logo: look.logo,
      search: { provider: 'local', options: { locales: searchTexts(byPrefix(locales, 'vitepress')) } },
      socialLinks: [{ icon: 'github', link: REPOSITORY }],
      componentsByLang: componentsByLang(locales),
    },
    markdown: {
      languages: [dotLang],
      config: (md) => {
        // `withDot` has put its own rule in place before it calls this, so these come first
        // for each block, and pass on what is not theirs. The casts: our types name only the
        // fields of a token that the rules read, and markdown-it wants its whole token.
        themeMarkdown(md as unknown as ThemeMarkdown, byPrefix(locales, 'vitepress'));
        sampleMarkdown(md as unknown as SampleMarkdown, translateForPage(byPrefix(locales, 'samples')));
      },
    },
    vite: { resolve: { alias: look.alias } },
  });

  // The cast: the plugin's type does not accept what `defineConfig` returns
  // (https://github.com/knowvah/dot-plugins/issues/148). VitePress does not check types here.
  // Code review: these casts turn off type checking of the config passed to withDot. Revisit if
  // issue #148 is fixed, and remove both.
  // Only a ```graphviz block is drawn when the site is built. A ```dot block shows its source.
  return withDot(config as Parameters<typeof withDot>[0], {
    renderLanguage: DRAWN_LANGUAGE,
    useCurrentColor: true,
    // A graph that cannot be drawn fails the build. By default its page would show an error.
    onError: 'throw',
  }) as typeof config;
}
