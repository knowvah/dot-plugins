# T5: Engine rules

## Task
Port the engine rules from `packages/vscode/src/preview.ts` to Kotlin, with one JSON table of cases that both
languages pass.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/engine/{Engines.kt,EngineDirective.kt}`, their tests,
`packages/jetbrains/src/test/resources/engine-cases.json`, `packages/jetbrains/src/web/engine-cases.test.ts`

## Reads
`packages/vscode/src/preview.ts:1-113`, its tests in `packages/vscode/src/preview.test.ts`,
`packages/core/src/shared.ts` (`normalizeEngine`), [parity.md](../parity.md) row 8

## Interface and notes
- Output: `Engines.BUILTIN` (the 11 names, in VS Code's order), `Engines.normalize(name)`, `findEngineDirective(text):
  EngineDirective?` (`engine`, `line`, `start`, `end`; 0-based, columns in UTF-16 units as in VS Code),
  `engineConflict(text, override): EngineConflict?`, `resolveEngine(override, directive, fallback): String`.
- The table: `[{name, text, override?, fallback, directive: {engine, line, start, end} | null, conflict: boolean,
  resolved}]`. Take the cases from the VS Code tests and add: `#` comments, `=` and `:`, mixed case, a blank line
  before the comment, CRLF line ends, a directive after graph content, an unknown engine name, a tab before `engine`.
- The vitest imports `findEngineDirective`, `engineConflict` and `resolveEngine` from `../../../vscode/src/preview.ts`
  (a pure module) and reads the same JSON. It changes nothing in `packages/vscode`.
- Pure Kotlin, no IDE classes.

## Acceptance criteria (write these tests first)
- Given `// engine: neato` above a graph, when the directive is looked for, then it is `neato` at line 0 with the
  columns of `engine: neato`.
- Given a directive on a line after the first graph content, when looked for, then there is none.
- Given override `fdp` and directive `neato`, when the conflict is asked, then it names both; given an equal override
  or none, then there is none.
- Given `engine-cases.json`, when the Kotlin test and the vitest run, then both pass every case.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T5): ...`.

**Observability:** N/A: pure functions.
**Rollback:** Reversible. Revert the commit.
