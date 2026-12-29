# T18: Explorer tab

## Task
Open the explorer as an editor tab for a file, one per file, and serve it the file's current text.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/{ExplorerVirtualFile.kt,ExplorerEditorProvider.kt,ExplorerEditor.kt,ExplorerService.kt}`,
tests, `plugin.xml`

## Reads
`packages/vscode/src/explorer-panel.ts`, `packages/vscode/src/explorer-commands.ts:40-106`,
[decisions.md](../decisions.md) D5, [parity.md](../parity.md) rows 14, 16, 23, 25,
[diagrams/data-flow.md](../diagrams/data-flow.md)

## Interface and notes
- `ExplorerVirtualFile(source)`: a `LightVirtualFile` named `Explore <name>`, equal by its source file, so the IDE
  keeps one tab per file. `ExplorerEditorProvider` accepts only it (`FileEditorPolicy.HIDE_DEFAULT_EDITOR`,
  `DumbAware`).
- `ExplorerService` (project service): `open(file)` opens or selects the tab and calls `ExplorerOffers.opened`;
  `editorFor(file)` for later tasks.
- `ExplorerEditor`: a `FileEditor` around `DotBrowser("/explorer.html")`. On `ready` (and on `reload`, T19): take the
  bytes, keep them as version N (only the newest), send `open{version, engine}`; `/file?v=N` answers those bytes as
  `application/octet-stream`, any other version 404.
- Bytes: the open document's text as UTF-8 if the file has a document (unsaved edits count); if the IDE will not load
  it as a document (too large), the file's bytes from disk. Read off the UI thread.
- Each `received`, `result`, `failed` and `violation` becomes one `ExplorerLog` line at info level (`failed` and
  `violation` at warn).
- The tab is not restored when the project reopens (a light file); that matches VS Code, whose panel is not restored
  either. Journal it if the IDE does otherwise.
- Keep the editor thin: version bookkeeping in a plain class (`FileVersions`) with tests.

## Acceptance criteria (write these tests first)
- Given a DOT file, when the service opens it, then one tab `Explore <name>` shows; opening it again selects that tab.
- Given `ready` from the page, when handled, then the current text (unsaved edits included) is version N and `open` is
  sent with it; `/file?v=N` returns those bytes and `/file?v=N-1` returns nothing.
- Given a file with no document, when opened, then its bytes come from disk.
- Given `received`, `result`, `failed` or `violation`, when handled, then exactly one log line is written, with the
  file's name and no contents.
- Given the tab is closed, when a late message arrives, then nothing happens and the browser is disposed.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T18): ...`.

**Observability:** The log lines of T17. Nothing else.
**Rollback:** Reversible. Revert the commit.
