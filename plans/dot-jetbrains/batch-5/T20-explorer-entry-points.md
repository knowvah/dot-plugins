# T20: Explorer entry points and offers

## Task
The ways into the explorer: the action, the two offers, and Select Layout Engine working in an explorer tab.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/actions/{OpenInExplorerAction.kt,SelectEngineAction.kt}`,
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/ExplorerOfferNotifier.kt`,
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/preview/DotPreviewEditor.kt`, tests, `plugin.xml`

## Reads
`packages/vscode/src/explorer-commands.ts`, `packages/vscode/src/extension.ts:26-47`, `packages/vscode/package.json`
(menus), [parity.md](../parity.md) rows 9, 13, 20, 22 and "Wording to keep"

## Interface and notes
- `OpenInExplorerAction` ("Open in Explorer"): for a DOT file in the selected editor, or selected in the Project view.
  Places: the split editor's toolbar, the editor's context menu, the editor tab's context menu, Find Action.
- `ExplorerOfferNotifier`: a `FileEditorManagerListener` (selection changed). For a DOT file, ask
  `ExplorerOffers.forSize` with the file's length; if true, show a balloon from a notification group `DOT` (declare it
  in `plugin.xml`) with the large-file text and an "Open in Explorer" action.
- `DotPreviewEditor`: connect T11's timeout listener: on `rendered` with `timedOut`, ask `forTimeout`; if true, show
  the timeout text with the same action.
- `SelectEngineAction`: also enabled in an explorer tab, acting on its source file. After the pick, if the explorer
  answers "kept its own positions", show the own-positions text from parity.md as an information balloon.
- The texts are in parity.md; copy them exactly.

## Acceptance criteria (write these tests first)
- Given a DOT file, when Open in Explorer runs from the preview toolbar, the editor's context menu or Find Action,
  then its explorer tab opens.
- Given a DOT file of 500,000 bytes or more becomes the selected editor, when that happens twice, then one
  notification offers the explorer, with VS Code's text.
- Given a preview render times out, when reported, then one notification offers the explorer with the timeout text;
  not after the user has opened the explorer for that file.
- Given Select Layout Engine runs in an explorer tab whose file has its own positions, when a pick is made, then the
  user is told the explorer keeps them, and the choice is still remembered for the preview.
- Given a file that is not DOT, when the actions update, then both are disabled and hidden.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T20): ...`.

**Observability:** N/A beyond T17-T19.
**Rollback:** Reversible. Revert the commit.
