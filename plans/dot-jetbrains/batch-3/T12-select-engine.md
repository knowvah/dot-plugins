# T12: Select Layout Engine

## Task
The action that picks a file's layout engine, shown in the preview's toolbar with the engine in use.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/actions/SelectEngineAction.kt`, tests, `plugin.xml`

## Reads
`packages/vscode/src/preview-manager.ts:186-209`, `packages/vscode/src/extension.ts:26-47`, [parity.md](../parity.md)
rows 6, 9 and "Wording to keep"

## Interface and notes
- A popup list (`JBPopupFactory`) of the 11 engines, the current one marked "current", title "Select Layout Engine",
  hint "Layout engine for NAME".
- A pick calls `EngineChoice.pick`; the preview redraws through the topic (T11).
- The action is enabled for a DOT file in the selected editor. T20 adds the explorer tab as a second place.
- Toolbar: add it to the split editor's toolbar; its text is `Engine: <name>` (a pure function), updated in
  `update()`.
- Also in the editor's context menu and in Find Action, as "Select Layout Engine".

## Acceptance criteria (write these tests first)
- Given a DOT file whose engine is `neato`, when the list is built, then it has the 11 engines in VS Code's order and
  `neato` is marked "current".
- Given a pick that differs from the directive or default, when applied, then it is remembered; given a pick equal to
  it, then the memory is cleared.
- Given the toolbar, when shown for that file, then the action reads `Engine: neato`.
- Given a file that is not DOT, when the action updates, then it is disabled and hidden.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T12): ...`.

**Observability:** N/A.
**Rollback:** Reversible. Revert the commit.
