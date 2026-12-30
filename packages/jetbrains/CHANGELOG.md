# Changelog

## 1.1.0

- **Completion.** Attribute names that fit the place, the values of an attribute (node
  shapes, styles, arrowheads, engines, color names with their color), node names and
  compass points.
- **Inspections with quick fixes.** `--` in a digraph or `->` in a graph, values an
  attribute does not have, colors that are not colors, unknown attributes and attributes
  where they do not apply. A quick fix corrects the edge operator and offers the nearest
  attribute name. Each inspection can be turned off under
  **Settings | Editor | Inspections | DOT**.
- **Syntax errors are shown in the editor.** 1.0.0 showed them only in the preview.
- **Navigation.** The Structure view, folding of blocks, lists and comments, and Go to
  Declaration, Find Usages and Rename for nodes.
- **Quick documentation** for attributes, with a link to the documentation. The link
  opens the page in the IDE's language when the documentation has it: 23 languages
  besides English.
- **Colors.** A swatch beside each color, and a picker that writes the color back.
- **Highlighting colors change.** Highlighting is now the plugin's own and uses the IDE's
  color scheme, so a DOT file can look different from 1.0.0. Set the colors under
  **Settings | Editor | Color Scheme | DOT**. The TextMate Bundles plugin is no longer
  needed.
- **Parentheses no longer close themselves.** DOT has none. Braces, brackets and quotes
  still do.
- Files above the IDE's size limit for code insight, 2,560,000 bytes unless you changed
  it, get highlighting only. The preview and the explorer are unchanged.

## 1.0.0

- **First release.** It does what the DOT extension for VS Code 1.9.0 does, in JetBrains
  IDEs 2026.2 and later.
- **Live preview** of `.dot` and `.gv` files beside the source, with syntax highlighting.
- **Eleven layout engines,** picked for each file with a button or with a comment such as
  `// engine: neato`. A warning with a quick fix shows when the two disagree.
- **Explorer for large graphs,** with search, focus and details for nodes and edges. It
  lays out files that have no positions, and offers itself for large files.
- **`dot` code blocks** are drawn in the Markdown preview.
- **Bundles `@knowvah/dot-engine` 2.21.3,** which matches Graphviz 16.1.3. Nothing has to
  be installed, and nothing is sent over the network.
