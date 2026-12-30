# T17: Parser, syntax tree, parser definition

## Task
Write the Kotlin parser as a mirror of the TypeScript one, with the element types and PSI classes the later tasks need.

## Writes
`K/lang/{DotParser.kt,DotParserDefinition.kt,DotElementTypes.kt,DotFile.kt}`, `K/psi/*.kt`, tests (`lang/DotParserTest.kt`)

## Reads
`packages/language/src/{tree.ts,parser.ts}`, `https://plugins.jetbrains.com/docs/intellij/implementing-parser-and-psi.html`, `https://plugins.jetbrains.com/docs/intellij/parsing-test.html`

## Interface and notes
- `DotParser` implements `PsiParser` over `PsiBuilder`: one function per rule of `parser.ts`, the same recovery points, errors through `builder.error` or error markers.
- Element types and PSI classes (plain `ASTWrapperPsiElement` subclasses) for: graph, statement list, node statement, edge statement, attribute statement, assignment, subgraph, attribute list, attribute, node id, port, id. Later tasks add behaviour to the id and node-id classes.
- Test with the parser definition registered in the test itself (a parsing test case, or an explicit registration with the test's disposable). `plugin.xml` is not touched in this task.
- Error messages are JetBrains' own; only the first error's start is shared (D8).

## Acceptance criteria (write these tests first)
- Given each case in the shared `fixtures/syntax`, when parsed, then the first `PsiErrorElement` starts at `firstError`, or there is none when it is null. A zero-length error counts by its offset.
- Given `digraph { a -> ; b -> c }`, then the tree has an error and still has an edge statement for `b -> c`.
- Given any fixture text, then the file's text equals the input (no token lost).
- Given 200 random strings from a seeded generator, when parsed, then the parser returns and the tree covers the text.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T17): ...`. Tick T17 in #137.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
