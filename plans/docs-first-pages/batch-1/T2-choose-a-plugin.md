# T2 Choose a plugin

Issue #115. Decisions: [D1](../decisions.md#d1-addresses), [D2](../decisions.md#d2-where-choose-a-plugin-links-to),
[D3](../decisions.md#d3-the-jetbrains-plugin-is-left-out).

## Task

**`docs-site/pages/choose-a-plugin.md`:**

1. A table first, "You use" and "Install": VitePress, Docusaurus, Eleventy, another tool with markdown-it, React,
   Angular/Svelte/Solid/plain HTML (`@knowvah/dot-core`, the web component; it needs a bundler such as Vite), VS Code.
   Then the two that are not for a tool: dot-explorer for a graph too large to read as a picture, and
   `@knowvah/dot-engine` itself.
2. For each, what a reader needs to decide and start: one or two sentences, the install command, the link of D2. No
   configuration: that belongs to the plugin's own page. VS Code: the Marketplace
   (`https://marketplace.visualstudio.com/items?itemName=knowvah.dot-vscode`) and Open VSX
   (`https://open-vsx.org/extension/knowvah/dot-vscode`).
3. `{#build-or-browser}`: the two ways compared in a table. What readers download, whether it works without JavaScript,
   whether the graph can change while the page is open, how the width of text is found (estimated in Node, measured in
   the browser; link `https://dot-engine.knowvah.com/guide/text-measurement`). Which plugins do which, and which can do
   both. Advice: at build time, unless the graph changes in the browser.
4. When dot-explorer is better: too large to read, readers need to search. What it costs: a script, WebGL2, positions.
5. When the library is better: graphs made or changed in code, positions or another output format, a plugin of your own.

**The other pages.** `index.md`: the main button leads to Getting started, the second to Choose a plugin, and "Learn
DOT" stays. `getting-started.md`: the link for other tools now goes to `/choose-a-plugin`, and its section about large
graphs to the part about dot-explorer.

**Navigation:** after Getting started. Label "Choose a plugin".

**Tests first**, in `page-facts.test.ts`: every published package has its name in an install command on the page and a
link to its folder's README, or to a page of this site below `/plugins/`; the VS Code extension's id (publisher and name
from its `package.json`) is there with both shops.

## Write-set

`docs-site/pages/{choose-a-plugin,getting-started,index}.md`, `docs-site/.vitepress/{i18n.ts,locale.ts}`,
`docs-site/test/{page-facts,i18n,config}.test.ts`, `docs-site/test/helpers/locale.ts`,
`docs-site/test/fixtures/locales/xx.ts`

## Read

`docs/plugins.md` in dot-engine's `docs-site/` (its page on the same question; read only, and do not copy its
sentences: that page is under the EPL-2.0), `packages/explorer/README.md:1-60`, `docs/dot-explorer/websites.md:1-40`

## Interface

In, from T1: the label in `NavLabels`, and the list of published packages in `page-facts.test.ts`.

## Acceptance criteria

- Given each package in `.release-please-manifest.json`, then the page has its install command and a link for it; when
  one is taken off the page, a test fails.
- Given each tool that the issue names, then the first table has a row for it.
- Given the start page, then its first two buttons lead to the two new pages.
- Given the text of both pages, then nothing about the engine version, the fence, dark mode or errors is explained
  twice: "Choose a plugin" links to the section instead.

## Quality bar, observability, rollback

The README's gates. Observability: N/A, no new observable operations. Rollback: reversible, by a revert.
