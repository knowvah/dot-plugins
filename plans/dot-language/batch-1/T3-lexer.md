# T3: Lexer

## Task
Turn any text into tokens that cover it completely.

## Writes
`packages/language/src/{token.ts,lexer.ts,lexer.test.ts,index.ts}`, `packages/language/fixtures/tokens/*`, `packages/language/fixtures/README.md`

## Reads
[contracts.md](../contracts.md#positions), the DOT grammar at `https://graphviz.org/doc/info/lang.html`, `packages/core/node_modules/@knowvah/dot-engine/README.md` (what the engine accepts)

## Interface and notes
- Token kinds needed: the six keywords (`strict`, `graph`, `digraph`, `subgraph`, `node`, `edge`, in any letter case), identifier, numeral, quoted string, HTML string, `{ } [ ] = ; , : +`, `->`, `--`, line comment `//`, block comment `/* */`, a `#` line (at the start of a line), white space, and a bad character. Settle the type names here and write them into `fixtures/README.md`; T16 uses the same names.
- A quoted string may hold `\"` and a backslash-newline. An HTML string is `<...>` with nested `<` `>` balanced. An unterminated string, comment or HTML string is one token to the end of the text; the parser reports it.
- No state beyond the position: the Kotlin lexer must be restartable at any token start (the platform re-lexes from there).
- Write at least 12 cases under `fixtures/tokens`: each kind, the unterminated forms, non-ASCII identifiers, a surrogate pair, CRLF line ends.

## Acceptance criteria (write these tests first)
- Given 1,000 random strings from a seeded generator (DOT punctuation, quotes, angle brackets, letters, newlines), when tokenized, then each result starts at 0, ends at the text length, has no gap or overlap, and nothing throws.
- Given each case in `fixtures/tokens`, when tokenized, then type, start and end of every token equal the expected list.
- Given `"abc`, `/* abc` and `<a<b>`, when tokenized, then each is one token of its kind running to the end of the text.
- Given `DiGraph`, then one keyword token; given `<a<b>c>`, then one HTML string token; given `# x` at the start of a line, then one comment token; given `a#b`, then no comment token.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T3): ...`. Tick T3 in #134.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
