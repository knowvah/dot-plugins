# DOT (Graphviz) Preview & Syntax — VS Code extension

A **live SVG preview**, syntax highlighting, **completion, checks and navigation**, and an
**interactive explorer for very large graphs**, for Graphviz **DOT** (`.dot` / `.gv`) files. Powered by the pure-TypeScript
[@knowvah/dot-engine](https://www.npmjs.com/package/@knowvah/dot-engine) (via
[`@knowvah/dot-core`](../core)). Rendering happens **in the extension host** —
no external Graphviz install, no `dot` binary on your PATH, no network.

**Matches Graphviz 16.1.3.** The bundled engine, `@knowvah/dot-engine` 2.21.3, is
a TypeScript port of Graphviz that is tested against the Graphviz 16.1.3 C
binary. The `dot` layout is the closest match. The force-directed layouts,
`sfdp` most of all, can place nodes differently. See the engine's
[known divergences](https://github.com/knowvah/dot-engine/blob/main/docs/known-divergences.md).

## Features

- **Syntax highlighting** for `.dot` and `.gv` (a TextMate grammar for
  `source.dot`), plus comment/bracket editing behavior.
- **Language features** — completion of attributes, values and node names, checks
  with quick fixes, an outline, go to, find and rename for nodes, hover on attributes,
  and color swatches with a picker. See [Language features](#language-features).
- **Live file preview** — `DOT: Open Preview to the Side` renders the active
  file to inline SVG in a webview beside the editor and re-renders as you type.
  Pick the layout engine per file with a leading line-comment directive, e.g.
  `// engine: neato` (see below); the panel title shows the active engine.
- **Explorer for large graphs** — `DOT: Open in Explorer` pans and zooms smoothly
  through graphs with tens of thousands of nodes. Search names and attributes, click a
  node to read its details, or focus on one part and merge the rest into dots. See
  [Exploring large graphs](#exploring-large-graphs).
- **Markdown preview** — ` ```dot ` fenced code blocks render as inline SVG in
  VS Code's built-in Markdown preview (build-time, no client scripts). Per-block
  directives work: ` ```dot engine=neato `, ` ```dot no-render ` (leave as a
  highlighted code block).
- **Readable in every theme** — diagrams keep Graphviz's black on white by default.
  The `dot.preview.useCurrentColor` setting makes them follow the editor's
  foreground color instead.

## Usage

Open a `.dot` or `.gv` file and either:

- click the **Open Preview to the Side** button in the editor title bar, or
- run **DOT: Open Preview to the Side** from the Command Palette, or
- press `Ctrl+K V` (`Cmd+K V` on macOS).

### Choosing a layout engine

There are three ways to set the engine, in **precedence order** (highest first):

1. **A remembered per-file selection.** Run **DOT: Select Layout Engine** (title
   bar, Command Palette) and pick from `dot`, `neato`, `fdp`, `sfdp`, `circo`,
   `twopi`, `osage`, `patchwork`, `nop`, `nop1`, `nop2`. A non-default pick is
   remembered for that file (in workspace state) and reused whenever you preview
   it. Picking the engine the file would use anyway clears the remembered
   selection.
2. **An in-file directive** in a leading line comment (before the graph):

   ```dot
   // engine: neato
   digraph { a -> b; }
   ```

   `# engine = fdp` works too; the match is case-insensitive and must appear
   before the graph body (later comments are ignored).
3. **The `dot.preview.defaultEngine` setting** — used when a file has neither a
   remembered selection nor a directive.

`nop`, `nop1` and `nop2` draw a graph with the positions it already has, such as the
output of `dot -Tdot`. Every node needs a `pos`. `nop2` also keeps the edge routes; the
others draw them anew.

The preview panel title shows the engine in use (e.g. `Preview graph.dot
(neato)`). `dot.preview.defaultEngine` also sets the default for ` ```dot `
blocks in the Markdown preview (a per-block ` engine=… ` still overrides it).

**Conflict warning.** Because a remembered selection outranks an in-file
directive, they can disagree. When they do, the extension raises a **Warning**
on the `// engine:` line (yellow squiggle + Problems panel) — e.g. *“This file
declares engine "neato", but a remembered selection "fdp" is overriding it.”* —
with a **Quick Fix** (`Ctrl+.`) to clear the remembered override so the declared
engine takes effect. (The syntax grammar itself can't detect this — it's
stateless; the check is a language diagnostic.)

## Language features

The extension reads DOT itself, as you type. It needs no Graphviz install and sends
nothing anywhere. What it knows about attributes comes from the feature catalogue of the
bundled engine: 187 attributes, 63 node shapes, 14 arrowheads, 15 styles and 679 color
names.

### Completion

Press `Ctrl+Space`, or type `=`, `[`, `,`, `:`, `->` or `--`.

- **Attributes** that fit the place: only node attributes in a node's `[ ]`, only edge
  attributes after an edge, and graph, cluster or subgraph attributes in a body.
- **Values** after `=`: node shapes after `shape=`, styles, arrowheads, layout engines
  after `layout=`, the listed values of attributes such as `rankdir` and `splines`, and
  color names, each with its color beside it.
- **Node names** after `->` or `--`, and where a statement starts. A name that needs
  quotes is written with them.
- **Compass points** after the `:` of a port, and the keywords `graph`, `digraph`,
  `strict`, `node`, `edge` and `subgraph` where they can stand.

### Checks

Problems show in the editor and in the **Problems** panel, with the source
`dot-language`, 200 ms after you stop typing.

| Check | Shown as | Quick fix (`Ctrl+.`) |
|---|---|---|
| A syntax error | Error | |
| `--` in a `digraph`, or `->` in a `graph` | Error | Change to the right operator |
| A value that is not one of the attribute's values, such as `rankdir=sideways` | Warning | |
| A value that is not a color, such as `color="#12"` | Warning | |
| An attribute that Graphviz does not have, such as `colour` | Information | Change to the nearest name, when one is close |
| An attribute where it does not apply, such as `rankdir` on a node | Information | |

Two settings turn checks off: [`dot.validate.enabled`](#settings) for all of them, and
[`dot.validate.unknownAttributes`](#settings) for unknown attributes only. Turn the
second off if your files carry attributes of your own for other tools.

### Outline, folding and nodes

- **Outline** — the graph, its clusters and subgraphs, and each node where it is first
  written, in the Outline view, the breadcrumbs and **Go to Symbol in Editor**.
- **Folding** — `{ }` blocks, `[ ]` lists and `/* */` comments that span several lines.
- **Go to Definition** leads to the first place a node is written. **Find All
  References** lists every place, and the other uses of the node under the cursor are
  highlighted. `a` and `"a"` are the same node.
- **Rename Symbol** (`F2`) renames a node everywhere in the file, and adds quotes when
  the new name needs them.

### Hover and colors

- **Hover** over the name of an attribute to see where it applies, its values or type,
  its default, the layout engines that read it, the bundled engine's note when it has
  one (for example that it ignores the attribute, or supports it in part), and a link to
  its documentation. The link opens the page in VS Code's display language when the
  documentation has it (23 languages besides English), and the English page otherwise.
- **Colors** — a swatch stands beside each color: a name, `#rgb`, `#rrggbb`,
  `#rrggbbaa`, three or four numbers for hue, saturation, brightness and opacity, and
  each color of a list such as `"red:blue"`. Click the swatch to pick another color. The
  picked color is written as `"#rrggbb"`, or `"#rrggbbaa"` when it is not opaque.

### Limits

- A file of more than 2,500,000 bytes gets none of the language features. The preview
  and the explorer still open it.
- Nothing is offered or checked inside HTML-like labels (`label=<...>`).
- Go to, find and rename work on nodes, within one file. Clusters and the graph's name
  are not renamed.
- When a file sets `colorscheme` anywhere, color names are not checked and get no swatch,
  because a name may then belong to that scheme. Colors of a Brewer scheme, such as
  `/accent3/1`, never get a swatch.
- Hover is for attribute names, not for their values.
- Numbers are not checked: `penwidth=wide` is not reported.

## Exploring large graphs

The explorer shows graphs that are too large for the SVG preview. Click **Open in
Explorer** in the preview's title bar, or run **DOT: Open in Explorer** from the Command
Palette or the editor title menu. The extension also
offers it, once per file per session, for files of 500 KB or more and when the
preview runs out of time.

- **Any DOT file opens.** If all nodes have a `pos`, the explorer uses it. Otherwise it
  lays the graph out with the [engine the preview uses](#choosing-a-layout-engine), and
  shows the engine in its title. The drawing looks like the preview. Nothing else has to be installed.
- **A large layout can take a long time.** The explorer shows how long it has run, and
  **Cancel** stops it. It stops by itself after 2 hours, or if it needs more than about
  4 GB of memory. Another engine may be much faster: use the **Select Layout Engine**
  button in the explorer's title bar. VS Code stays responsive meanwhile.
- **Move** by dragging or by holding an arrow key; `Shift` is faster. **Zoom** with the
  wheel, a pinch, or `+` and `-`. `0` shows the whole graph.
- **Focus** keeps detail around one node and merges distant nodes into dots. Turn it on or off
  with `F` or the button between `+` and `-`. Click a node or a dot to move the focus there.
  Stepping through search matches moves it too.
- **The on-screen controls** do the same. Drag their handle to another corner, or click it
  for the next one. The explorer remembers the corner.
- **Search** with `Ctrl+F` (`Cmd+F` on macOS) or `/`. It looks in names and attribute
  values, ignoring case. `HOST=example` looks in one attribute. `Enter` and
  `Shift+Enter` step through the matches, and `Escape` closes the search.
- **Click a node or an edge** to see its attributes. Click an empty spot to clear.
- **Edits are not followed live.** After an edit, a bar says "File changed". Choose
  **Reload** to show the new version. An open search is repeated.
- **Large graphs start as an overview** with every curve and node. The full drawing, with
  text and arrowheads, shows once at most 4,000 items are in view.
- **Images show only if their data is in the file.** For images in other files, use the
  preview.
- **A file with positions but no drawing,** as `dot -Tdot` writes, gets plain shapes. Use
  `-Txdot` to keep the drawing.
- **Files over 50 MB cannot be opened,** because VS Code does not share them with
  extensions.
- **It needs WebGL2,** which VS Code normally has.

If something goes wrong, look at **DOT Explorer** in the Output panel. It never
contains anything from your file.

## Building from source

This package lives in the [`dot-plugins`](../..) pnpm workspace.

```bash
pnpm install
pnpm --filter dot-vscode build       # esbuild → dist/extension.js (bundled)
pnpm --filter dot-vscode typecheck
pnpm --filter dot-vscode test         # vitest — unit tests
pnpm --filter dot-vscode test:vscode  # tests in a real VS Code, oldest supported and latest
pnpm --filter dot-vscode package      # vsce → dot-vscode-<version>.vsix
```

`build` bundles the extension host (`dist/extension.js`), the render worker
(`dist/render-worker.js`), the explorer's layout process (`dist/layout-process.js`) and the explorer's page (`dist/explorer.js`) with esbuild,
inlining `@knowvah/dot-core`, `@knowvah/dot-engine` and `@knowvah/dot-explorer`, so the packaged `.vsix` ships with no `node_modules`. To debug,
open this folder in VS Code and press **F5** (Run Extension) after a `build`.

### Measuring speed

The benchmark needs a GPU, a quiet machine, and `4elt.gv` and `world.gv` from the
Graphviz source, in `share/examples`:

```sh
export DOT_EXPLORER_GRAPHS_DIR=~/graphviz/share/examples
pnpm --filter dot-vscode bench --wait
pnpm --filter dot-vscode bench:remote
```

- `bench` opens each graph five times in a new VS Code with a temporary profile, and
  saves to `bench/results/m3.md`. Keep the window visible. It works like the
  [explorer's own benchmark](../explorer/README.md#measuring-speed), with the same
  limits and options.
- `bench:remote` opens each graph from a local Dev Container. It needs Docker and
  the Dev Containers extension. It shows that remote sessions work and how much is
  sent, not the speed of a real network.

## Architecture

Pure, `vscode`-free modules keep the logic unit-testable: `src/preview.ts`
(engine directive + webview HTML wrapping) and `src/render-service.ts` (the
terminable worker pool). `src/render-worker.ts` is the worker-thread entry that
actually renders. `src/extension.ts` is the thin imperative shell — command,
webview panel, debounced document-change syncing. Grammar and language
association are declarative (`package.json` `contributes`).

The file preview renders in a **worker thread** with a timeout: a non-terminating
graph is killed via `worker.terminate()` and reported as a timeout, so it can't
freeze the extension host. Edits are debounced (200 ms) and stale renders are
dropped (latest edit wins).

The explorer is a separate webview that runs `@knowvah/dot-explorer` under its own
content policy. `src/explorer-panel.ts` sends it the document's text, and
`src/webview/` is the code inside it. The design is in
[docs/dot-explorer](../../docs/dot-explorer/design.md#vs-code-webview).

## Settings

- **`dot.validate.enabled`** (default `true`) — show the [checks](#checks) in DOT
  files. Off removes them all; completion, hover and the rest stay on. A change takes
  effect at once.
- **`dot.validate.unknownAttributes`** (default `true`) — report attributes that
  Graphviz does not have. Turn it off for files with attributes of your own. The other
  checks stay on.
- **`dot.preview.defaultEngine`** (default `dot`) — the layout engine used when
  a file has no remembered selection and no `// engine:` directive; also the
  default for Markdown-preview ` ```dot ` blocks (a per-block ` engine=… ` still
  wins). Read per render in both previews, so a change is observed on the next
  render — no reload. See *Choosing a layout engine*.
- **`dot.preview.renderTimeoutSeconds`** (default `60`, min `1`) — how long the
  file preview waits for a render before aborting to a timeout message. Because
  rendering is off the main thread, this never freezes the editor; raise it for
  very large graphs, lower it if you want a runaway graph reported sooner. The
  value is read per render, so changes take effect immediately (no reload).
- **`dot.preview.useCurrentColor`** (default `false`) — when on, the diagram's
  black strokes and text are remapped to the editor's foreground color so the
  diagram follows your theme. Off by default because Graphviz paints a white
  diagram background, so native black stays legible in any theme; with it on, a
  dark theme's near-white foreground would nearly vanish on that white canvas.
  Enable it only if you also make the graph background transparent (e.g.
  `bgcolor="transparent"`). Read per render in both previews, so a change is
  observed on the next render — no reload.

## Known limitations (v1)

- **Markdown preview renders synchronously.** markdown-it fence rules can't be
  async, so ` ```dot ` blocks in the Markdown preview render in-process on the
  extension host — a pathological non-terminating graph there could hang the
  preview (the standalone file preview is unaffected; it uses the worker above).
  @knowvah/dot-engine's documented infinite-loop cases are rare.
- **HTML labels in the Markdown preview.** VS Code's built-in Markdown preview
  sanitizes rendered HTML (DOMPurify). Standard SVG shapes and text render, but
  `<foreignObject>` — which Graphviz emits for HTML-like labels
  (`label=<<table>…>>`) — is stripped by the sanitizer, so those labels won't
  show *in the Markdown preview*. Plain (string-label) graphs are unaffected,
  and the standalone **file preview** renders HTML labels correctly (it's the
  extension's own webview, not subject to the Markdown preview sanitizer).

## Licensing

The extension's own code is **MIT** (see [LICENSE](LICENSE)). Three parts are
licensed under **EPL-2.0** instead, and keep that license:

- the bundled layout engine,
  [@knowvah/dot-engine](https://github.com/knowvah/dot-engine)
- `syntaxes/dot.tmLanguage.json` (the `source.dot` TextMate grammar), which comes
  from the same project
- the table of attributes, values and color names behind the
  [language features](#language-features). It is data taken from the engine's feature
  catalogue and from the color names of [Graphviz](https://gitlab.com/graphviz/graphviz)

`THIRD_PARTY_NOTICES.txt`, inside the extension, has the full license of every
bundled package. The build writes it from what was actually bundled, and fails if
a package has no license file or an unexpected license.
