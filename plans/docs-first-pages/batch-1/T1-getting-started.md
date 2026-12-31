# T1 Getting started

Issue #115. Decisions: [D1](../decisions.md#d1-addresses), [D4](../decisions.md#d4-getting-started-uses-vitepress),
[D5](../decisions.md#d5-dark-mode-is-described-as-it-works-today),
[D6](../decisions.md#d6-the-error-on-the-page-is-a-real-one), D7. Facts: the table in `decisions.md`.

## Task

**`docs-site/pages/getting-started.md`:**

1. From nothing to a graph, with VitePress. This worked as it stands:
   `npm init -y`, `npm i -D vitepress @knowvah/vitepress-plugin-dot @knowvah/dot-engine`; `.vitepress/config.mts` with
   `withDot(defineConfig({ title: 'My docs' }))`; `.vitepress/theme/index.ts` with the default theme and
   `@knowvah/vitepress-plugin-dot/style.css`; `index.md` with a ` ```dot ` block; `npx vitepress dev`. Show the
   Markdown, and under it what it becomes, as a ` ```graphviz ` block with the same graph.
   Say that another tool needs other files, and link to its README ([D2](../decisions.md#d2-where-choose-a-plugin-links-to));
   T2 changes that to a link to "Choose a plugin".
2. What the plugins share, one section each: `{#engine-version}`, `{#fence-options}`, `{#dark-mode}`, `{#errors}`,
   `{#large-graphs}`.
   - *Engine version:* which package needs which, Node, the `nop` engines, VS Code.
   - *Fence options:* `engine=`, `no-render`, and `client`/`build`; the names of the engines with a link to dot-engine's
     page about them; what React and the web component have instead.
   - *Dark mode:* D5, with the CSS. A label on a node with a fill needs a `fontcolor`.
   - *Errors:* the broken graph as a ` ```dot ` block, and the panel as HTML; where line and column are missing;
     `onError: 'throw'`, and that Docusaurus does not follow it yet (#153).
   - *Large graphs:* when a drawing is no longer useful, what dot-explorer does instead and what it needs; `timeout`.

**Navigation:** the page in `PAGES` (`i18n.ts`), after Home; its label in `NavLabels` (`locale.ts`), `EN` and the
test's language.

**Tests first**, in a new `docs-site/test/page-facts.test.ts`, reading the page's text:

- the panel on the page is what `dotMarkdown` of the workspace's plugin makes of the graph shown beside it, with the
  default options (`createMarkdownRenderer` of VitePress, as in `config.test.ts`)
- each rule in the page's CSS block is also in `custom.css`
- the lowest engine version in each published package's `peerDependencies`, and the lowest Node in `engines`, are in
  the section `engine-version`. The published packages are the keys of `.release-please-manifest.json`
- the five anchors exist

## Write-set

`docs-site/pages/getting-started.md`, `docs-site/.vitepress/{i18n.ts,locale.ts}`,
`docs-site/test/{page-facts,i18n,config}.test.ts`, `docs-site/test/helpers/{locale,lint}.ts`,
`docs-site/test/fixtures/locales/xx.ts`

## Read

`docs-site/.vitepress/README.md` ("Add a page"), `docs-site/test/pages.test.ts`, `docs-site/test/helpers/files.ts`,
`docs-site/.vitepress/theme/custom.css`, `packages/core/src/{shared,render}.ts`, `packages/vitepress/src/`

## Interface

Out, for T2: `NavLabels` has a field for the page; `page-facts.test.ts` has the list of published packages (folder,
name, `package.json`).

## Acceptance criteria

- Given the site, when a reader opens `/getting-started`, then it is in the navigation and the sidebar, and
  `docs:build` finds no dead link.
- Given the panel in the page is changed by one word, then a test fails. Try it once.
- Given a published package that asks for another lowest engine version, then a test fails until the page has it.
- Given every graph on the page, then the tests of `pages.test.ts` pass for it without a new entry in `sample-words.ts`.

## Quality bar, observability, rollback

The README's gates. Observability: N/A, no new observable operations. Rollback: reversible, by a revert.
