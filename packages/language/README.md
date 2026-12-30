# @knowvah/dot-language

The DOT language as an editor sees it: a lexer, a parser that never fails, checks with fixes, completion, outline
and node navigation. It is private to this repository and is not published.

- [`dot-vscode`](../vscode) bundles the TypeScript in `src/`.
- [`dot-jetbrains`](../jetbrains) has the same rules in Kotlin. It reads only `data/` and `fixtures/`.

A feature that one editor lacks, or answers differently, is a bug. Two things hold the implementations together:

| Folder | What |
|---|---|
| `data/` | `dot-table.json`, every attribute with its places, values and link, and the names of shapes, arrows, styles, engines and colours (generated, see below); `messages.json`, the texts of the checks and fixes, written by hand. Both editors ship the files in this folder |
| `fixtures/` | Cases that both test suites must pass. See [fixtures/README.md](fixtures/README.md) |

## Scripts

```bash
pnpm --filter @knowvah/dot-language build      # dist/index.js and the declarations
pnpm --filter @knowvah/dot-language typecheck
pnpm --filter @knowvah/dot-language test
```

## The attribute table

`data/dot-table.json` is generated. Never edit it by hand.

```bash
node packages/language/scripts/generate-table.mjs                       # the pinned sources: gives the same file
node packages/language/scripts/generate-table.mjs <commit> <tag>        # a newer dot-engine commit, Graphviz tag
```

It is built from three sources, named in the file's `source` block:

- the feature catalogue of [dot-engine](https://github.com/knowvah/dot-engine)
  (`docs-site/.vitepress/catalog/*.json`) at a pinned commit: the attributes, shapes, arrows, styles and engines;
- the list of files in that repository at the same commit: `docsLocales`, the languages in which
  [dot-engine's documentation](https://dot-engine.knowvah.com/docs/) has every page the table links to. An
  editor links to its own language when it is in that list, and to English otherwise;
- Graphviz's `lib/common/color_names` and `lib/common/svgcolor_names` at a pinned tag: the RGB values of the
  colour names.

To move to a newer catalogue, run the script with the new commit, change the pinned commit in the script and in
`src/table.test.ts`, and run the tests of both editors.

## Licence

MIT, as the rest of the repository, except `data/dot-table.json`: it is made from dot-engine's catalogue and
Graphviz's colour files, both under the Eclipse Public License 2.0, and carries that licence.
