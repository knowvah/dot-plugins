# T13: Conflict warning and quick fix

## Task
Warn on the `engine:` directive when a remembered engine overrides it, and offer the fix that clears the memory.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/diagnostics/{EngineConflictAnnotator.kt,ClearEngineOverrideFix.kt}`,
tests, `dot-textmate.xml`

## Reads
`packages/vscode/src/preview-manager.ts:225-270`, [parity.md](../parity.md) row 10 and "Wording to keep"

## Interface and notes
- An `Annotator` registered for language `textmate` in `dot-textmate.xml`; it does nothing unless `DotFiles.isDot`.
  Annotate once per file (on the file element), with the range from `engineConflict` turned into document offsets.
- Severity warning, VS Code's wording from parity.md. The fix is an `IntentionAction` named "Clear remembered engine
  override" that calls `EngineChoice.clear`.
- After a pick or a clear, restart the analysis for that file (`DaemonCodeAnalyzer.restart(psiFile)`) so the warning
  comes and goes at once.
- If an annotator for `textmate` is not called for these files, try an `ExternalAnnotator` for the same language; if
  neither works, stop (README stop 3). Journal which one was used.
- Keep the message and the offset arithmetic in pure functions.

## Acceptance criteria (write these tests first)
- Given a remembered `fdp` and `// engine: neato`, when the file is analysed, then one warning covers exactly `engine:
  neato` with the wording in parity.md.
- Given that warning, when the fix is applied, then the memory is removed, the warning is gone after the next
  analysis, and the preview uses `neato`.
- Given no memory, or a memory equal to the directive, when analysed, then there is no warning.
- Given a `.txt` file handled by TextMate, when analysed, then the annotator adds nothing.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T13): ...`.

**Observability:** N/A.
**Rollback:** Reversible. Revert the commit.
