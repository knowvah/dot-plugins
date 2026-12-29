# DOT Preview and Explorer

A plugin for JetBrains IDEs, 2026.2 and later.

<!-- Plugin description -->
Syntax highlighting, a live preview and an explorer for very large graphs, for
[Graphviz](https://graphviz.org) DOT files (`.dot` and `.gv`).

Everything runs inside the IDE. There is no Graphviz to install, no `dot` program on your
PATH, and nothing is sent over the network.

- **Live preview.** A `.dot` or `.gv` file opens with its drawing beside the source, and
  the drawing follows as you type.
- **Layout engines.** Pick `dot`, `neato`, `fdp`, `sfdp`, `circo`, `twopi`, `osage`,
  `patchwork`, `nop`, `nop1` or `nop2` for each file, with a button or with a comment such
  as `// engine: neato`.
- **Explorer for large graphs.** Pan and zoom smoothly through graphs with tens of
  thousands of nodes, search names and attributes, and click a node to read its details.
- **Markdown.** `dot` code blocks are drawn in the IDE's Markdown preview.
- **Syntax highlighting**, comment toggling and bracket pairs.

The drawings match Graphviz 16.1.3. They are made by
[@knowvah/dot-engine](https://github.com/knowvah/dot-engine), a TypeScript port of
Graphviz that is tested against the Graphviz program.

Source code and issues: [github.com/knowvah/dot-plugins](https://github.com/knowvah/dot-plugins).
<!-- Plugin description end -->

It does what the [DOT extension for VS Code](../vscode) does, with the same engine and the
same explorer. [What differs](#limits-and-differences-from-the-vs-code-extension) is listed
below.

## Features

- **Syntax highlighting** for `.dot` and `.gv`, with the grammar the VS Code extension
  uses. **Comment with Line Comment** writes `//`, and brackets and quotes close
  themselves.
- **Live preview.** A DOT file opens as a split editor: the source on one side and the
  drawing on the other. The drawing is made again 200 ms after you stop typing. A graph
  that cannot be drawn shows the reason, with its line and column.
- **A layout engine for each file.** The toolbar shows the engine in use, such as
  `Engine: dot`. See [Choosing a layout engine](#choosing-a-layout-engine).
- **Explorer for large graphs.** **Open in Explorer** shows graphs that are too large for
  the preview. See [Exploring large graphs](#exploring-large-graphs).
- **Markdown preview.** `dot` code blocks are drawn in the IDE's Markdown preview. See
  [Markdown](#markdown).
- **Readable in every theme.** Diagrams keep Graphviz's black on white. A setting makes
  them follow the editor's foreground color instead.
- **Matches Graphviz 16.1.3.** The engine, `@knowvah/dot-engine` 2.21.3, is tested
  against the Graphviz 16.1.3 program. The `dot` layout is the closest match. The
  force-directed layouts, `sfdp` most of all, can place nodes differently. See the
  engine's [known divergences](https://github.com/knowvah/dot-engine/blob/main/docs/known-divergences.md).

## Usage

Open a `.dot` or `.gv` file. It opens with the source and the drawing side by side. The
buttons at the top right of the editor, which every split editor in the IDE has, show the
source only, both, or the drawing only.

The toolbar beside those buttons has two more:

- **Engine: _name_** picks the layout engine for this file.
- **Open in Explorer** opens the file in the explorer.

Both are also in the editor's context menu and the editor tab's context menu, and
**Find Action** finds them as **Select Layout Engine** and **Open in Explorer**. Neither
has a keyboard shortcut. You can give them one in **Settings | Keymap**.

A file of 500,000 bytes or more opens with the source only, so that opening it does not
start a long render. Show the drawing with the buttons at the top right, or use the
explorer.

A render that takes longer than the time limit is stopped, and the preview says
"Render timed out after 60000 ms." The limit is a [setting](#settings).

## Choosing a layout engine

There are three ways to set the engine. The first one that applies is used:

1. **A remembered choice for the file.** Click **Engine: _name_**, or run **Select Layout
   Engine**, and pick from `dot`, `neato`, `fdp`, `sfdp`, `circo`, `twopi`, `osage`,
   `patchwork`, `nop`, `nop1` and `nop2`. The IDE remembers the choice for that file, in
   the project's workspace file. Picking the engine the file would use anyway clears the
   remembered choice.
2. **A comment in the file,** before the graph:

   ```dot
   // engine: neato
   digraph { a -> b; }
   ```

   `# engine = fdp` works too. Upper and lower case do not matter. A comment after the
   graph has begun is ignored.
3. **The Default layout engine setting,** when the file has neither.

`nop`, `nop1` and `nop2` draw a graph with the positions it already has, such as the output
of `dot -Tdot`. Every node needs a `pos`. `nop2` also keeps the edge routes, and the others
draw them anew.

**Conflict warning.** A remembered choice outranks a comment in the file, so the two can
disagree. When they do, the comment gets a warning, such as: _This file declares engine
"neato", but a remembered selection "fdp" is overriding it in the preview._ Press
`Alt+Enter` on it and choose **Clear remembered engine override** to make the comment
count again.

## Exploring large graphs

The explorer shows graphs that are too large for the preview. Click **Open in Explorer**
in a DOT file's toolbar, or choose it from the context menu of the editor, of the editor's
tab, or of the file in the Project view. The explorer opens in a tab of its own, named
`Explore graph.dot (dot)`. The IDE also offers it, once for each file in a session, for
files of 500,000 bytes or more and when the preview runs out of time.

- **Any DOT file opens.** If all nodes have a `pos`, the explorer uses it. Otherwise it
  lays the graph out with the [engine the preview uses](#choosing-a-layout-engine), and
  shows the engine in the tab's name. The drawing looks like the preview.
- **A large layout can take a long time.** The explorer shows how long it has run, and
  **Cancel** stops it. It stops by itself after 2 hours, or when it runs out of memory,
  which is at about 3.7 GB. Another engine may be much faster: use the **Select Layout
  Engine** button above the explorer. The IDE stays responsive meanwhile.
- **Move** by dragging or by holding an arrow key. `Shift` is faster. **Zoom** with the
  wheel, a pinch, or `+` and `-`. `0` shows the whole graph.
- **Focus** keeps detail around one node and merges distant nodes into dots. Turn it on or
  off with `F` or the button between `+` and `-`. Click a node or a dot to move the focus
  there. Stepping through search matches moves it too.
- **The on-screen controls** do the same. Drag their handle to another corner, or click it
  for the next one. The explorer remembers the corner.
- **Search** with `Ctrl+F` (`Cmd+F` on macOS) or `/`. It looks in names and attribute
  values, ignoring case. `HOST=example` looks in one attribute. `Enter` and `Shift+Enter`
  step through the matches, and `Escape` closes the search.
- **Click a node or an edge** to see its attributes. Click an empty spot to clear.
- **Edits are not followed live.** After an edit, a bar says "File changed". Choose
  **Reload** to show the new version. An open search is repeated.
- **Large graphs start as an overview** with every curve and node. The full drawing, with
  text and arrowheads, shows once at most 4,000 items are in view.
- **Images show only if their data is in the file.** For images in other files, use the
  preview.
- **A file with positions but no drawing,** as `dot -Tdot` writes, gets plain shapes. Use
  `-Txdot` to keep the drawing.
- **It needs WebGL2,** which the IDE's embedded browser normally has.

## Markdown

In the IDE's Markdown preview, a code block marked `dot` is drawn as a diagram:

````markdown
```dot
digraph { a -> b; }
```
````

- ` ```dot engine=neato ` lays that block out with another engine.
- ` ```dot no-render ` leaves the block as code.
- The **Default layout engine** and **Use the editor's foreground color** settings apply
  here too.
- A block that cannot be drawn shows the reason in place of the diagram.

This needs the Markdown plugin, which comes with the IDE.

## Settings

**Settings | Tools | DOT**. A change is used at the next render, with no restart.

- **Default layout engine** (`dot`). The engine for a file that has no remembered choice
  and no `// engine:` comment, and for Markdown blocks that name none.
- **Render timeout (seconds)** (`60`, at least `1`). How long the preview waits for a
  render before it stops it. Rendering does not block the editor, so raise this for very
  large graphs.
- **Use the editor's foreground color** (off). Draws black lines and text in the editor's
  foreground color, so that the diagram follows your theme. It is off because Graphviz
  paints a white background, on which a dark theme's light foreground would nearly vanish.
  Turn it on only if you also make the background transparent, with
  `bgcolor="transparent"`.

## Limits, and differences from the VS Code extension

- **The engine is shown on a button,** `Engine: dot`, not in a title, and `dot` is shown
  too.
- **No keyboard shortcut** opens the preview. A DOT file opens with it.
- **Links in a drawing do not open** from the preview of a file. In the Markdown preview
  they open as other links there do.
- **Very deep graphs.** A layout runs in a web worker, whose call stack is about half as
  deep as the one a layout has in VS Code. A graph that needs very deep recursion, such as
  a very long chain of nodes, may be laid out there and fail here.
- **A layout's memory** ends at about 3.7 GB, the embedded browser's limit, not at 4 GB.
- **No 50 MB limit.** The explorer reads larger files too.
- **Markdown blocks are drawn on the preview's own thread,** as in VS Code. A graph whose
  layout never ends would hang the Markdown preview. The preview of a file is not affected.
- **The spell checker** may underline Graphviz attribute names, such as `rankdir`, in a
  DOT file.
- **Messages go to the IDE's log,** not to an output channel. See
  [Troubleshooting](#troubleshooting).
- **JetBrains Gateway and remote development** have not been tested.

## Troubleshooting

- **"The DOT preview and explorer need the IDE's embedded browser (JCEF), which this IDE
  runs without."** The IDE was started on a Java runtime without JCEF. Run **Choose Boot
  Java Runtime for the IDE** from **Find Action**, pick a runtime "with JCEF", and
  restart. Editing DOT files works meanwhile.
- **DOT files have no colors.** Highlighting uses the **TextMate Bundles** plugin, which
  comes with the IDE. Enable it in **Settings | Plugins**. The warning about a remembered
  engine needs it too. The preview and the explorer work without it.
- **A banner says "Plugins supporting \*.dot files found".** The IDE offers other vendors'
  plugins, because highlighting comes from a TextMate grammar. Choose **Ignore
  extension**.
- **Another plugin for DOT files is installed.** It may take over `.dot` and `.gv` files
  and their highlighting. The preview and the explorer go by the file's name, so they
  should still be offered. This combination has not been tested.
- **`dot` blocks stay code in the Markdown preview.** Enable the **Markdown** plugin in
  **Settings | Plugins**.
- **The explorer says it needs WebGL2.** The embedded browser is running without graphics
  acceleration, as it may on a remote desktop or in a virtual machine.
- **Anything else.** Open the IDE's log with **Help | Show Log in Finder** (or
  **Explorer**, or **Files**) and look for lines with `#com.knowvah.dot`. They never
  contain anything from your file. For more detail, add `#com.knowvah.dot` under
  **Help | Diagnostic Tools | Debug Log Settings**. The extra lines hold what a page wrote
  to its console, which may quote your graph: read them before you share the log.

## Building from source

This package lives in the [`dot-plugins`](../..) pnpm workspace. It needs Node 26, pnpm
and JDK 21.

```bash
pnpm install
pnpm -r build                 # the packages the plugin's pages are made of
cd packages/jetbrains
./gradlew buildPlugin         # build/distributions/dot-jetbrains-<version>.zip
./gradlew check               # Kotlin tests, 90% line coverage, the zip's contents, the listing
./gradlew verifyPlugin        # JetBrains Plugin Verifier: the oldest and the newest supported IDE
./gradlew runIde              # a sandbox IDE with the plugin installed
./gradlew smokeTest           # opens files in a sandbox IDE and checks what it draws
```

To try a build, choose **Install Plugin from Disk** under the gear in
**Settings | Plugins** and pick the zip.

- **The plugin is always compiled against IntelliJ IDEA 2026.2,** the oldest supported
  IDE, which Gradle downloads once (about 1.5 GB). A zip compiled against a newer IDE may
  not load in an older one.
- **An installed IDE** can be named in `local.properties` (not in git), as
  `platformLocalPath=/path/to/IntelliJ IDEA.app/Contents`. The smoke run then opens that
  IDE, and the verifier checks against it. `-PplatformLocalPath=` runs everything in
  2026.2.
- **The smoke run** opens an IDE window for 15 to 45 seconds. With two large graphs from
  the Graphviz source it also measures the explorer's speed:

  ```sh
  export DOT_EXPLORER_GRAPHS_DIR=~/graphviz/share/examples
  ./gradlew smokeTest
  ```

  It fails if `4elt.gv` takes more than 2 s to show or moves at less than 60 frames a
  second, or if `world.gv` takes more than 8 s or moves at less than 30. Without the
  variable it says that it skipped the two checks.
- Gradle runs this folder's pnpm build itself. It writes the pages' scripts, the grammar
  and `THIRD_PARTY_NOTICES.txt` under `build/generated`; none of it is in git.

Kotlin holds the IDE's side: editors, actions, settings and the rules for the engine. The
pages are TypeScript, in `src/web`, and use [`@knowvah/dot-core`](../core) and
[`@knowvah/dot-explorer`](../explorer). The design of the explorer is in
[docs/dot-explorer](../../docs/dot-explorer/design.md).

## Licensing

The plugin's own code is **MIT** (see [LICENSE](LICENSE)). Two parts are licensed under
**EPL-2.0** instead, and keep that license:

- the layout engine, [@knowvah/dot-engine](https://github.com/knowvah/dot-engine)
- the DOT grammar used for highlighting, which comes from the same project

`THIRD_PARTY_NOTICES.txt`, inside the plugin's jar, has the full license of every bundled
package. The build writes it from what was actually bundled, and fails if a package has no
license file or an unexpected license.
