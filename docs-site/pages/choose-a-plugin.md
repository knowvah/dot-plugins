# Choose a plugin

Look for the tool that you use. Each name leads to a short description and the command that installs
the package.

| You use | Install |
| --- | --- |
| [VitePress](#vitepress) | `@knowvah/vitepress-plugin-dot` |
| [Docusaurus](#docusaurus) | `@knowvah/docusaurus-plugin-dot` |
| [Eleventy](#eleventy) | `@knowvah/eleventy-plugin-dot` |
| [Another tool with markdown-it](#markdown-it) | `@knowvah/dot-markdown-it` |
| [React](#react) | `@knowvah/dot-react` |
| [Angular, Svelte, Solid or plain HTML](#web-component) | `@knowvah/dot-core` |
| [VS Code](#vs-code) | the extension `knowvah.dot-vscode` |

Two packages are not for one tool, but for one purpose:

| You want | Install |
| --- | --- |
| [To show a graph that is too large for a picture](#large-graphs) | `@knowvah/dot-explorer` |
| [To work with graphs in your own code](#library) | `@knowvah/dot-engine` |

Every `npm` command below also installs `@knowvah/dot-engine`, which makes the drawings.
[Which versions you need](/getting-started#engine-version) is on the page "Getting started".

::: warning
Do you show graphs that other people wrote? Such a graph can run a script in your readers' browsers.
Show only graphs that you trust, and read the
[notes on security](https://github.com/knowvah/dot-engine#security) first.
:::

## Tools for websites

You write a graph as a block in a Markdown file, and the plugin puts the drawing in its place.

### VitePress {#vitepress}

```bash
npm i -D @knowvah/vitepress-plugin-dot @knowvah/dot-engine
```

[Getting started](/getting-started) shows each step.

[More about this plugin](https://github.com/knowvah/dot-plugins/tree/main/packages/vitepress#readme)

### Docusaurus {#docusaurus}

```bash
npm i -D @knowvah/docusaurus-plugin-dot @knowvah/dot-engine
```

You need Docusaurus 3 or later. It works in `.md` and in `.mdx` files.

[More about this plugin](https://github.com/knowvah/dot-plugins/tree/main/packages/docusaurus#readme)

### Eleventy {#eleventy}

```bash
npm i -D @knowvah/eleventy-plugin-dot @knowvah/dot-engine
```

You need Eleventy 3 or later.

[More about this plugin](https://github.com/knowvah/dot-plugins/tree/main/packages/eleventy#readme)

### Another tool with markdown-it {#markdown-it}

```bash
npm i @knowvah/dot-markdown-it @knowvah/dot-engine
```

Many programs read Markdown with [markdown-it](https://github.com/markdown-it/markdown-it). This
plugin is for each of them that lets you add a markdown-it plugin, and for your own scripts. A script
of your own needs `markdown-it` too: `npm i markdown-it`.

[More about this plugin](https://github.com/knowvah/dot-plugins/tree/main/packages/markdown-it#readme)

## Components for web apps

A component draws a graph in the reader's browser.

### React {#react}

```bash
npm i @knowvah/dot-react @knowvah/dot-engine
```

You need React 18 or later. You give the component the text of a graph. It draws again when its graph
changes.

[More about this component](https://github.com/knowvah/dot-plugins/tree/main/packages/react#readme)

### Angular, Svelte, Solid or plain HTML {#web-component}

```bash
npm i @knowvah/dot-core @knowvah/dot-engine
```

This package has the web component `<dot-diagram>`. Register it once in a script, with
`defineDotDiagram()` from `@knowvah/dot-core/element`; before that, the tag shows nothing. Its
attribute `graph` holds the text of the graph, encoded with `encodeURIComponent`.

Your project needs a tool that puts npm packages into the page, such as [Vite](https://vite.dev).

[More about this component](https://github.com/knowvah/dot-plugins/tree/main/packages/core#readme)

## VS Code {#vs-code}

```bash
code --install-extension knowvah.dot-vscode
```

You need VS Code 1.150 or later. The extension shows the drawing next to a `.dot` or `.gv` file while
you type. It also draws the graphs in the Markdown preview.

Get it from the [Marketplace](https://marketplace.visualstudio.com/items?itemName=knowvah.dot-vscode),
or from [Open VSX](https://open-vsx.org/extension/knowvah/dot-vscode) for editors such as VSCodium.

[More about this extension](https://github.com/knowvah/dot-plugins/tree/main/packages/vscode#readme)

## When the site is built, or in the browser {#build-or-browser}

A drawing on a website is made in one of two ways:

<!-- Code review: the sizes on this page, 320 KB here and 480 KB for dot-explorer, were measured by hand
with dot-engine 2.24.2 (minified, gzip), and no test checks them. Revisit when dot-engine or
dot-explorer is updated. -->

| | When the site is built | In the browser |
| --- | --- | --- |
| Your readers download | the page, with the drawing in it | the page and dot-engine, about 320 KB compressed |
| Without JavaScript | the drawing is there | there is no drawing |
| The graph can change while the page is open | no | yes |
| The width of text is | estimated | measured with the reader's font |

The last row matters when a label is a little too wide or too narrow for its node.
[Text measurement](https://dot-engine.knowvah.com/guide/text-measurement) says why.

**Draw when the site is built, unless the graph changes while the page is open.**

- **VitePress, Docusaurus, Eleventy and markdown-it** can do both. They draw when the site is built,
  unless you ask for the browser: for one graph with
  [`client`](/getting-started#fence-options), or for all with the option `mode: 'client'`.
- **React and the web component** draw in the browser only. The React component follows a change of
  the graph. `<dot-diagram>` draws once, when it is added to the page: for another graph, add a new
  one.

## A graph that is too large for a picture {#large-graphs}

```bash
npm i @knowvah/dot-explorer @knowvah/dot-engine
```

Choose dot-explorer when a drawing has so many nodes that nobody can read it, or when your readers
have to search in it. They can move through the graph, zoom in, search, and click a node to see its
details. It was tested with 148,201 nodes; a graph of that
size needs more than 1 GB of memory in the browser.

For a small graph, a plugin is better, because dot-explorer costs more:

- Your readers download scripts of about 480 KB compressed, and the graph. The README has a smaller
  number, which is out of date ([issue 154](https://github.com/knowvah/dot-plugins/issues/154)).
- Their browser needs JavaScript and WebGL2.
- All nodes in your file need positions. You add them once, before you publish, with a
  [short script](https://github.com/knowvah/dot-plugins/blob/main/docs/dot-explorer/websites.md#every-site).

The [guide for websites](https://github.com/knowvah/dot-plugins/blob/main/docs/dot-explorer/websites.md)
has the steps for VitePress, Docusaurus, Eleventy and React.

[More about dot-explorer](https://github.com/knowvah/dot-plugins/tree/main/packages/explorer#readme)

The extension for VS Code has this viewer built in, and adds the positions itself.

## Graphs in your own code {#library}

```bash
npm i @knowvah/dot-engine
```

Use the library directly when no plugin fits:

- Your code makes the graph, or changes it before it is drawn.
- You need the positions of the nodes, or another format than SVG.
- You draw graphs in a program that is not a website.

[Getting started with dot-engine](https://dot-engine.knowvah.com/guide/getting-started) shows how.

Do you want to write a plugin for another website tool? Then start with
[`@knowvah/dot-core`](https://github.com/knowvah/dot-plugins/tree/main/packages/core#readme). It has
the parts that our plugins share, such as the options of a block and the panel for errors.
