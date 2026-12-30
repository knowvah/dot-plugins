# Changelog

## 1.10.0

- **Completion.** Attribute names that fit the place, the values of an attribute (node
  shapes, styles, arrowheads, engines, color names with their color), node names and
  compass points.
- **Checks with quick fixes.** Syntax errors, `--` in a digraph or `->` in a graph,
  values an attribute does not have, colors that are not colors, unknown attributes and
  attributes where they do not apply. A quick fix corrects the edge operator and offers
  the nearest attribute name. Two new settings, `dot.validate.enabled` and
  `dot.validate.unknownAttributes`, turn the checks off.
- **Navigation.** An outline of the graph, its clusters and its nodes. Folding of blocks,
  lists and comments. Go to Definition, Find All References and Rename Symbol for nodes.
- **Hover.** The facts of an attribute, with a link to its documentation. The link opens
  the page in VS Code's display language when the documentation has it: 23 languages
  besides English.
- **Colors.** A swatch beside each color, and a picker that writes the color back.
- Files of more than 2,500,000 bytes get none of these. The preview and the explorer
  are unchanged.

## 1.9.0

- **Images in the explorer.** Images whose data is in the DOT file itself are now drawn.
  For images in other files, use the preview.
- **Arrowheads in Focus.** Lines between two single nodes show their arrowheads. Lines to
  a dot that stands for several nodes do not.
- **New engines: `nop`, `nop1` and `nop2`.** They draw a graph with the positions it
  already has, such as the output of `dot -Tdot`. `nop2` also keeps the edge routes.
- **Clearer errors.** When a graph cannot be drawn, the message now gives the reason, such
  as which node has no position.
- **Bundles `@knowvah/dot-engine` 2.21.3** (was 2.16.0). It adds `splines=compound` for
  `fdp`, `overlap=voronoi`, and `smoothing` and `rotation` for `sfdp`.
  Some `neato`, `fdp` and `sfdp` diagrams may place nodes differently than before.

## 1.8.0

- **Focus in the explorer.** Press `F`, or the button between `+` and `-`, to keep detail
  around one node and merge distant nodes into dots. Click a node or a dot, or step
  through search matches, to move the focus.
- **Bundles `@knowvah/dot-engine` 2.16.0** (was 2.15.0), which works out the merged view.

## 1.7.0

- **The explorer shows the real drawing.** Shapes, curves, arrowheads, clusters, fonts
  and colors look as they do in the preview. Graphs with more than 4,000 items in view show an
  overview with every curve and node, and the full drawing once you zoom in. Images
  are not shown.
- **Moving is smooth.** Hold an arrow key, `+` or `-`. `Shift` makes the arrows faster.
- **On-screen controls** to move and zoom. Drag them to the corner you like, and the
  explorer remembers it.
- **Deeper graphs can be laid out,** such as very long chains of nodes.
- **Bundles `@knowvah/dot-engine` 2.15.0** (was 2.14.4), which lets the explorer read
  clusters.

## 1.6.0

- **The explorer opens any DOT file.** Files without positions are laid out by the
  built-in engine, with the layout engine you chose for the preview. You no longer need
  to run Graphviz first.
- **Open the explorer from the preview** with the button in its title bar.
- **Long layouts are fine.** The explorer shows the elapsed time and a Cancel button.
  A layout runs in a process of its own, so VS Code stays responsive, and stops after
  2 hours.
- **Change the engine from the explorer** with the button in its title bar.

## 1.5.0

- **Search in the explorer.** Press `Ctrl+F` (`Cmd+F` on macOS) or `/` to find nodes
  by name or by any attribute value. `HOST=example` searches one attribute. Every match
  is highlighted, and `Enter` steps through them.
- **Select and read details.** Click a node or an edge to see all of its attributes.
- **Fix:** closing a preview right after an edit no longer causes an error.
- **Bundles `@knowvah/dot-engine` 2.14.4** (was 2.14.3). It fixes `neato` layouts that
  use `model=circuit` with `mode=KK`.

## 1.4.0

- **Explorer for large graphs.** `DOT: Open in Explorer` pans and zooms smoothly
  through graphs with tens of thousands of nodes. The file needs stored positions,
  as Graphviz writes with `-Tdot`. The extension offers it for files of 500 KB or
  more and when a preview runs out of time, once per file per session.
- **Raised the minimum supported VS Code version to 1.150.0** (was 1.125.0).
- **README fix.** Diagrams stay black on white unless `dot.preview.useCurrentColor`
  is on. The README said they always follow the theme.

## 1.3.1

- **Third-party notices.** The extension now includes `THIRD_PARTY_NOTICES.txt`,
  with the license of every package bundled into it. `@knowvah/dot-engine` is
  licensed under EPL-2.0. No functional change.

## 1.3.0

- **Matches Graphviz 16.1.3.** Bundles `@knowvah/dot-engine` 2.14.3 (was 2.3),
  which is tested against the Graphviz 16.1.3 C binary. Some diagrams may
  position nodes and edges slightly differently than before.
- **Striped clusters render.** `style=striped` on a cluster now draws its color
  stripes.
- **Self-loops render with `splines=ortho`.** They were missing before.
- **Files with more than one graph preview the first graph** instead of
  reporting a syntax error.
- **Stricter syntax, as in Graphviz.** An attribute statement without brackets,
  such as `node;`, is now reported as a syntax error. Write `node [];` instead.

## 1.2.0

- **Bundles `@knowvah/dot-engine` 2.3** (was 1.2). Layouts follow the newer
  engine, so some diagrams may position nodes and edges slightly differently.
- **Unknown layout engines name the problem.** An `// engine: foo` directive
  or a ` ```dot engine=foo ` fence now reports that the engine is invalid,
  instead of the generic "The graph could not be laid out or rendered."

## 1.1.0

- **Raised the minimum supported VS Code version to 1.125.0** (was 1.85.0).
  Existing installs on older VS Code builds keep working, but they will no
  longer receive updates — upgrade VS Code to continue getting them. There is
  no functional change to the extension itself in this release; the bump aligns
  the declared engine with the `@types/vscode` version the extension builds
  against, and narrows the range of VS Code builds this extension is tested on.

## 1.0.1

- Fix a Marketplace publish failure caused by an invalid tag: the `@knowvah/dot-engine`
  keyword (a leftover from an engine rename) can't be a Marketplace tag because
  tags may not start with `@`. Replaced it with `svg`. No functional change.

## 1.0.0

First stable release.

- Syntax highlighting for Graphviz **DOT** (`.dot` / `.gv`) files.
- Live SVG **preview** (_Open Preview to the Side_, `Ctrl`/`Cmd`+`K` `V`),
  rendered in a worker thread with a configurable timeout so a pathological
  graph can never hang the editor.
- Per-file **layout-engine** selection (_Select Layout Engine_), an
  `// engine:` directive, and the `dot.preview.defaultEngine` setting.
- Renders ` ```dot ` fenced blocks in VS Code's built-in **Markdown preview**.
- Diagrams render **native black by default**; opt into theme-aware colors with
  `dot.preview.useCurrentColor`. Both settings apply live — no window reload.
- **No external Graphviz install** — powered by the pure-TypeScript
  `@knowvah/dot-engine`, bundled into the extension (no `dot` binary, no
  network).
