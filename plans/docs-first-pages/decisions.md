# Decisions

All were taken without the maintainer (`--unattended`). Each can be undone by a later commit.

## Auto-confirmed (unattended)

### D1 Addresses

**Decision.** `/choose-a-plugin` and `/getting-started`, both in the navigation and the sidebar. The pages of #116 to
#124 are expected at `/plugins/<name>`; nothing is created for them now. The shared sections have fixed anchors,
which the plugin pages link to:

`/getting-started#engine-version`, `#fence-options`, `#dark-mode`, `#errors`, `#large-graphs`, and
`/choose-a-plugin#build-or-browser`.

Written as `## Title {#anchor}`, so that they survive a translation and a new title.

**Turned down:** a third page for what is shared. The issue puts it into Getting started.

### D2 Where "Choose a plugin" links to

**Decision.** Until a plugin has its page, the link goes to its README on GitHub,
`https://github.com/knowvah/dot-plugins/tree/main/packages/<folder>#readme`. Each of #116 to #123 replaces its own link.

**Turned down:** links to pages that do not exist (the build fails on them); empty pages (they would be published).

### D3 The JetBrains plugin is left out

**Decision.** The page does not mention it. #124 adds it "once it is published" and has that as a condition of its own.

**Evidence.** On 2026-12-30 JetBrains Marketplace has the plugin (37953) with `"approve": false`: uploaded, not public.

### D4 Getting started uses VitePress

**Why.** It needs the fewest files, draws at build time, and is what this site itself runs on. Tried while planning in
an empty folder with the packages from npm: the build passes and the page has the drawing.

**Turned down:** Docusaurus (a project of many files before the first graph), React and the web component (they draw
in the browser and have no fence, so the shared part would not follow from the example).

### D5 Dark mode is described as it works today

**Decision.** The section says: drawings are black on white unless `useCurrentColor` is on; the option changes the
lines only; and it gives the two CSS rules that correct the background and the labels, naming #147. A test keeps those
rules equal to the ones in this site's own `custom.css`.

**Turned down:** showing the option alone, as the READMEs do. In dark mode it gives light lines on a white box (#147).
Waiting for #147: it needs a decision of the maintainer, and nothing else here depends on it.

### D6 The error on the page is a real one

**Decision.** The page holds the HTML of the error panel for `digraph { a -> }`, and a test compares it with what the
plugin makes from that graph.

**Turned down:** drawing the broken graph in the page (this site fails its build on one, on purpose); a picture (it
gets old, and screen readers cannot read it).

### D7 Graphs on the two pages use single letters as names

**Why.** The source is also shown inside a Markdown block, where the site does not translate words. With letters, the
source and the drawing are the same in all languages, and no entry in `sample-words.ts` is needed.

## Facts checked while planning

On 2026-12-30, with Node 26.3.1 and the packages from npm: 4.10.0, dot-engine 2.24.2, VitePress 1.6.4. No shipped
source has changed since the tag of 4.10.0, except tests and a README.

| Fact | Source |
|---|---|
| All npm packages need `@knowvah/dot-engine` 2.0.0 or later; dot-explorer needs 2.16.0. Drawing and errors work with 2.0.0 in build and client mode | `peerDependencies`; tried |
| `nop`, `nop1` and `nop2` are refused by 2.0.0 and 2.16.0, and work from 2.20.0 | tried; READMEs |
| The packages ask for Node 26 or later, which is the current LTS (26.15.1) | `engines`; nodejs.org |
| The VS Code extension brings its own engine and needs nothing installed | `packages/vscode/README.md` |
| A fence is drawn when its language is exactly `dot`; `DOT`, `gv` and `graphviz` are not. Options follow, separated by spaces | `packages/core/src/shared.ts`, `parseFenceInfo`; tried |
| In VitePress, `{engine=neato}` is ignored: the graph is drawn with `dot` | tried |
| Engine names may be written in any case. An unknown one gives the error panel with the list of names | tried |
| `client` and `build` in a fence choose where one graph is drawn. `client` needs a component registered in the browser. VS Code draws such a block like any other | `packages/markdown-it/src/index.ts`, `packages/vscode/src/markdown.ts` |
| React has the prop `engine`, `<dot-diagram>` the attribute `engine`. They have no fence | `packages/react/src/index.tsx`, `packages/core/src/element.ts` |
| The panel at build time: "Graphviz render error", line and column for a syntax error, a sentence, the message of the parser. Docusaurus, and every drawing in the browser, show the sentence only | `render.ts`, `errorPanel`; `packages/docusaurus/src/index.ts`; tried |
| `onError: 'throw'` fails the build in VitePress, Eleventy and markdown-it. Docusaurus ignores it | tried; #153 |
| `timeout` (milliseconds) draws each graph in a Node process of its own and shows a panel when it takes longer. Build time only | `render.ts`; tried |
| In the browser the engine is loaded with the first graph: about 1 MB, 320 KB compressed | esbuild, minified, gzip |
| The React and the Vue component draw again when a property changes. `<dot-diagram>` draws once, when it is added to the page | the three components |
| On the server the React component is an empty box | `packages/react/src/index.tsx` |
| dot-explorer needs WebGL2 and a graph with positions, and loads about 310 KB compressed (wrong: about 480 KB, see #154). Tested up to 148,201 nodes | `packages/explorer/README.md` |
| `npm init -y` writes `"type": "commonjs"`. The configuration has to be `config.mts`, not `config.ts`, to be safe there | tried with `.mts`; VitePress's own guide |
| `@knowvah/dot-core` has no stylesheet, although its README says so in the part about Angular | `exports` in its `package.json`. For #116 to correct |
