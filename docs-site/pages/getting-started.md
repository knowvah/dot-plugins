# Getting started

You start with an empty folder and end with a page that shows a drawn graph. The example uses
[VitePress](https://vitepress.dev), a tool that makes websites from Markdown files. With another
tool the files are different: see [Choose a plugin](/choose-a-plugin).

You need [Node](https://nodejs.org) 26 or later. You do not need to install Graphviz.

## Your first graph {#first-graph}

**1. Make a folder and install the packages.**

```bash
mkdir my-docs
cd my-docs
npm init -y
npm i -D vitepress @knowvah/vitepress-plugin-dot @knowvah/dot-engine
```

::: warning
VitePress 1 brings an old version of Vite, and its development server has known security problems.
Start it as in step 5, without `--host`, so that other computers cannot reach it. Stop it when you do
not need it. The finished site does not contain it.
:::

**2. Add the plugin to VitePress.** Save this as `.vitepress/config.mts`:

```ts
import { defineConfig } from 'vitepress';
import { withDot } from '@knowvah/vitepress-plugin-dot';

export default withDot(defineConfig({ title: 'My docs' }));
```

Your editor may mark `defineConfig` as a type error. That is
[a mistake in our types](https://github.com/knowvah/dot-plugins/issues/148); the site works.

**3. Add the styles.** Save this as `.vitepress/theme/index.ts`:

```ts
import DefaultTheme from 'vitepress/theme';
import '@knowvah/vitepress-plugin-dot/style.css';

export default DefaultTheme;
```

<!-- Code review: a strict type check reports TS2882 on the CSS imports in theme/index.ts. Revisit if
an editor shows it in a fresh project; then add it to the sentence on type errors in step 2. -->

**4. Write a page.** Save this as `index.md`:

````md
# My first graph

```dot
digraph {
  rankdir=LR
  a -> b -> c
  a -> c
}
```
````

**5. Look at it.** Start VitePress, and open the address that it prints:

```bash
npx vitepress dev
```

In place of the block, the page shows this drawing:

```graphviz
digraph {
  rankdir=LR
  a -> b -> c
  a -> c
}
```

Change the text, and the drawing follows. Do you see the text of the graph, and no drawing? Then check
the names of the two files in `.vitepress`, and that the block starts with `dot`.

Stop the server with Ctrl+C. `npx vitepress build` writes the finished site to `.vitepress/dist`. The drawings are part of its pages, so your readers load no script for them.

To learn the language, read the [guide to DOT](https://dot-engine.knowvah.com/docs/). The rest of
this page is about what all the plugins have in common.

## Which versions you need {#engine-version}

The plugins draw with `@knowvah/dot-engine`. You install it next to the plugin, and so you choose
its version. For a new project, take the latest.

| Package | Needs `@knowvah/dot-engine` |
| --- | --- |
| `@knowvah/dot-explorer` | 2.16.0 or later |
| all other npm packages | 2.0.0 or later |

- The npm packages need Node 26 or later.
- The [engines](#fence-options) `nop`, `nop1` and `nop2` need dot-engine 2.20.0 or later.
- The extension for VS Code has its own copy of dot-engine. You install nothing else.

## Options in the block {#fence-options}

In Markdown, a graph is drawn when the language of its block is exactly `dot`, in small letters.
Blocks with `gv` or `graphviz` stay text. The option `renderLanguage` of the plugin sets another
language. Write the options of one block after the language, with spaces between them:

````md
```dot engine=neato
graph { a -- b -- c -- a }
```
````

| Option | What it does |
| --- | --- |
| `engine=neato` | places the nodes with another layout engine |
| `no-render` | shows the text of the graph, not a drawing |
| `client` | draws this graph in the reader's browser |
| `build` | draws this graph when the site is built, which is the default |

- **Engines:** `dot` (the default), `neato`, `fdp`, `sfdp`, `circo`, `twopi`, `osage` and
  `patchwork`. For a graph that already has positions there are `nop`, `nop1` and `nop2`.
  [Choosing a layout engine](https://dot-engine.knowvah.com/docs/engines) shows what each is for.
- **`client`** needs a component that you register once in your site. Without it, the page shows
  nothing in place of the graph. The README of your plugin says how: find it in
  [Choose a plugin](/choose-a-plugin). [This comparison](/choose-a-plugin#build-or-browser) says when
  `client` is useful. The Markdown preview of VS Code ignores `client` and `build`.
- **React and the web component** have no block. Give the engine to the component:
  `<DotDiagram engine="neato">` in React, `<dot-diagram engine="neato">` in HTML.

<!-- Code review: these tags show the engine only; the graph itself is required too. Revisit if readers
copy them as complete examples. -->

::: warning
In VitePress, do not write options in braces. It removes `{engine=neato}` before the plugin can read
it, and the graph is drawn with `dot`.
:::

## Dark mode {#dark-mode}

Drawings are black on a white background, in dark mode too. To give them the colours of your page,
do two things.

**1. Turn on `useCurrentColor`.** Black lines, arrows and fills then take the colour of the text around
the drawing. The labels do not yet: that is step 2. In VitePress, change the `export default` in
`.vitepress/config.mts` to this, and keep the two imports above it:

```ts
export default withDot(
  defineConfig({ title: 'My docs' }),
  { useCurrentColor: true },
);
```

Put all options that you use in the same object, for example
`{ useCurrentColor: true, onError: 'throw' }`.

The other plugins for Markdown and the React component have an option with the same name. The web
component has the attribute `use-current-color`.

**2. Add these rules to the CSS of your site.** The option does not change the white background and
the labels yet ([issue 147](https://github.com/knowvah/dot-plugins/issues/147)), and light lines on
white are hard to see.

```css
.dot-diagram svg > .graph > polygon:first-of-type[fill='white'] {
  fill: none;
}
.dot-diagram svg text:not([fill]) {
  fill: currentColor;
}
```

In VitePress, save them as `.vitepress/theme/custom.css`, and add `import './custom.css';` to
`.vitepress/theme/index.ts`.

::: tip
The label of a node with a light fill also becomes light in dark mode. Give such a node a dark
`fontcolor`, for example `fontcolor="#111111"`. Do not use `black` there: the label would change
with the page again.
:::

In VS Code, leave the setting `dot.preview.useCurrentColor` off. These rules do not reach its
previews.

## When a graph has an error {#errors}

An error in a graph does not stop the build. The page shows a panel in its place. This graph has an
arrow that leads nowhere:

```dot
digraph { a -> }
```

And this is what a reader sees:

<div class="dot-diagram-error" role="alert"><strong>Graphviz render error</strong> <code>line 1, column 16</code><br>There is a syntax error in the DOT source.<br><code>Expected &quot;#&quot;, &quot;-&quot;, &quot;.&quot;, &quot;/*&quot;, &quot;//&quot;, &quot;&lt;&quot;, &quot;\&quot;&quot;, &quot;{&quot;, [ \t\r\n], [0-9], [A-Za-z_\x80-\u{FFFF}], or [Ss] but &quot;}&quot; found.</code></div>

<!-- Code review: this example keeps role="alert", so a screen reader may announce it as a real error.
Revisit if a check with a screen reader shows that it does. -->

The panel names the line and the column, counted from the first line of the graph, and then what the
parser expected. In Docusaurus, and when a graph is drawn in the browser, it has only the sentence
in the middle.

An unknown engine gives a panel too, with the names that you can use. A misspelled option does not: in
`engin=neato` it is ignored, and the graph is drawn with `dot`.

To find errors before your readers do, let the build fail. Change the `export default` to this:

```ts
export default withDot(
  defineConfig({ title: 'My docs' }),
  { onError: 'throw' },
);
```

This works for graphs that are drawn when the site is built. The plugin for Docusaurus does not
follow this option yet ([issue 153](https://github.com/knowvah/dot-plugins/issues/153)).

## Very large graphs {#large-graphs}

With hundreds of nodes, a drawing gets hard to read, and it makes the page large. For such a graph
there is dot-explorer, in which your readers can move, zoom and search.
[A graph that is too large for a picture](/choose-a-plugin#large-graphs) says what it needs.

A large graph can also hold up your build. With `timeout`, you say how many milliseconds a drawing
may take. Change the `export default` to this:

```ts
export default withDot(
  defineConfig({ title: 'My docs' }),
  { timeout: 10000 },
);
```

<!-- Code review: the time includes starting Node and loading dot-engine, not only the drawing. Revisit
if readers report that a small value fails every graph. -->

A graph that takes longer is stopped, and [the panel](#errors) says so. With this option, each graph
is drawn in a Node process of its own, which makes the build slower. It has no effect on graphs that
are drawn in the browser.

::: warning
With `timeout`, a panel can also show details of the computer that built the site, such as the folder
where Node is installed ([issue 155](https://github.com/knowvah/dot-plugins/issues/155)). Before you
publish, search the finished site for `exceeded the` and `could not be rendered`, or let the build
fail with `onError: 'throw'`.
:::
