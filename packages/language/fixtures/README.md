# Shared fixtures

One set of cases for both editors. The TypeScript tests in this package and the Kotlin tests in
`packages/jetbrains` read the same files, so a feature that one editor answers differently fails a test. A change
to a file here changes what both editors must do. Never adjust a case for one editor.

## Layout

`<kind>/<case>.gv` holds the DOT text and `<kind>/<case>.json` beside it holds what is expected.

- A cursor is written `<caret>` in the `.gv` file, at most once. The marker is removed before the text is used,
  and offsets in the JSON file count the text without it.
- Offsets are UTF-16 code units, 0-based, end exclusive: the same number in a JavaScript string and in a Java
  string. Lines are 0-based.
- Files are UTF-8 with `\n` line ends, read as they are. A case that needs `\r\n` or a missing final newline has
  exactly that in the file.

| Kind | `<case>.json` |
|---|---|
| `tokens` | `[["<type>", start, end], ...]`, covering the whole text with no gaps |
| `syntax` | `{ "firstError": <offset> or null }` |
| `diagnostics` | `{ "options": { "unknownAttributes": true }, "expected": [{ "code", "level", "start", "end", "message", "fix": { "title", "start", "end", "text" } }] }`; `options` and `fix` optional; sorted by start |
| `completion` | `{ "labels": ["..."] }`, compared as a set |
| `structure` | `{ "outline": [{ "kind", "name", "start", "end", "rangeStart", "rangeEnd", "children": [] }], "folds": [[startLine, endLine]] }` |
| `nodes` | `{ "name": "a", "occurrences": [[start, end]], "renameTo": "b" }`, and `<case>.after.gv` when `renameTo` is set; `name` null when the cursor is not on a node |
| `hover` | `{ "name", "appliesTo", "values", "type", "default", "engines", "status", "note", "url" }` or `null` |
| `colors` | `[{ "start", "end", "rgba": [r, g, b, a] }]`, each 0-255 |

## Syntax errors

`syntax/<case>.json` says where the first syntax error starts. Both parsers place an error the same way:

- Tokens that fit nowhere are one error, from the first of them to the last.
- Something missing (a `}`, a value after `=`, a node after `->`) is reported at the end of the last token before
  the gap that is not white space or a comment, with an empty range. One place gets one such report.
- A string, an HTML-like string or a block comment without its end is an error from its start to the end of the
  text, and nothing is reported after it.
- Nothing after the graph's closing brace is an error: Graphviz reads one graph and stops.
- An edge operator that does not fit the graph (`--` in a digraph) is not a syntax error. It is the check
  `edge-operator`.

Every case here was compared with dot-engine: it refuses each text with an error, and accepts each without.

## Token types

The lexers of both editors give a token one of these types. Every character of a text belongs to exactly one token.

| Type | Text |
|---|---|
| `strict`, `graph`, `digraph`, `subgraph`, `node`, `edge` | The keyword, in any letter case |
| `identifier` | Letters, digits and `_`, not starting with a digit. Every character outside ASCII is a letter |
| `numeral` | `-?(digits(.digits?)? \| .digits)`. No exponent: `1e5` is the numeral `1` and the identifier `e5` |
| `quotedString` | `"..."`. A backslash takes the next character with it, so `\"` does not end the string |
| `htmlString` | `<...>` with the `<` and `>` inside it balanced |
| `leftBrace`, `rightBrace`, `leftBracket`, `rightBracket` | `{` `}` `[` `]` |
| `equals`, `semicolon`, `comma`, `colon`, `plus` | `=` `;` `,` `:` `+` |
| `directedEdge`, `undirectedEdge` | `->` `--` |
| `lineComment` | `//` up to the line end |
| `blockComment` | `/* ... */` |
| `hashComment` | `#` up to the line end, anywhere in a line |
| `whitespace` | A run of spaces, tabs, `\r` and `\n`, and of byte order marks (U+FEFF) that no letter or digit follows |
| `badCharacter` | One character that starts none of the above |

- A string or a block comment without its end is one token to the end of the text.
- A line comment or `#` comment ends before the `\n`, and before the `\r` of a `\r\n`. A `\r` alone does not end
  it.
- The rules are those of Graphviz's scanner as dot-engine has them. They differ from the grammar page of
  graphviz.org where the scanner does: `#` starts a comment anywhere in a line, and a byte order mark that a
  letter or digit follows is the first letter of a name.

## Readers

- TypeScript: `cases(kind)` in `../test/helpers/fixtures.ts` returns `{ name, text, caret, expected, after }` for
  every case of a kind.
- Kotlin: the tests under `packages/jetbrains/src/test` read this folder from the repository.
