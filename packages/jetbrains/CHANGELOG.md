# Changelog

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
