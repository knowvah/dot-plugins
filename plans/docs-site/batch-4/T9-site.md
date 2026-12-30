# T9 Configuration, look, two pages

Issue #114. Decisions: [D2](../decisions.md#d2-without-the-theme-the-site-still-builds-but-is-never-deployed-that-way),
[D5](../decisions.md#d5-the-pages-are-in-docs-sitepages), [D6](../decisions.md#d6-three-kinds-of-dot-block-as-on-dot-engines-site).

## Task

**`config.ts`**, after dot-engine's:

- `base: '/'`, `srcDir: 'pages'`, `cleanUrls`, `metaChunk: true` (with 24 languages it keeps the site well below the
  limits of GitHub Pages; #140), local search, a link to this repository. Dead links stay errors, VitePress's default.
- `withDot(…, { renderLanguage: 'graphviz', useCurrentColor: true })` from `@knowvah/vitepress-plugin-dot`, as a user of
  the plugin would write it. `withDot` installs its rule first and then calls the site's own `markdown.config`, so
  `themeMarkdown` and `sampleMarkdown` go there and end up in front of it.
- `locales` from `LOCALES`, each checked with `assertLocaleComplete`; the component texts by `lang` in `themeConfig`.
- The theme from T2: an alias for `@knowvah/theme/vitepress` to `theme/plain.css` when it is not installed, and then no
  logo and no icon.

**`theme/index.ts`**: the default theme; `@knowvah/theme/vitepress`; the plugin's `style.css`; `custom.css`;
`StaleBanner` above each page; `DotSample` in a chunk of its own, loaded by the pages that have one.

**`custom.css`**: what this site's own drawings and headings need. Nothing for features it does not have.

**Pages.** `index.md`: what the plugins are for, in two sentences; links to Examples, to this repository and to
dot-engine.knowvah.com for DOT itself. No link to a page that #115 to #124 have yet to write. `examples.md`: one
drawing made at build time, one live sample with `engine=neato`, one block of source, with a sentence on each.
Write for people whose first language is not English: short sentences, common words.

**Scripts:** `docs:build` runs `copy-brand-assets.mts`, `i18n-status.mts --write-hashes`, then `vitepress build`;
`docs:dev` the same with `vitepress dev`; `docs:preview`.

## Read

`../dot-engine/docs-site/.vitepress/{config.ts,theme/index.ts,theme/custom.css}`, `packages/vitepress/src/index.ts`,
`packages/vitepress/README.md`, `packages/core/src/shared.ts:11-60`.

If Vite hands the theme's CSS to Node during server rendering, set `vite.ssr.noExternal` for it.

## Acceptance criteria

- Given the configuration, then `base` is `/`, and its languages are exactly those in `LOCALES`.
- Given every `dot sample` and `graphviz` block of the English pages, then the published engine draws it without an
  error or a warning, and each word it shows is in `SAMPLE_TEXTS` or `KEPT`.
- Given `docs:build` with the theme, then `dist` has both pages, `examples.html` contains the build-time drawing as
  `<svg>` and the live sample's text, and the CSS contains the theme's brand colour.
- Given `docs:build` with the theme out of reach, then it passes with one warning; with `DOCS_REQUIRE_THEME=1` it fails.
- Given a link to a page that does not exist, then the build fails. Try it once and take it out again.
- Given `index.html`, then no chunk of the engine is preloaded.

## Quality bar, observability, rollback

The README's gates, now with `docs:build`. Observability: N/A, no new observable operations. Rollback: reversible.
