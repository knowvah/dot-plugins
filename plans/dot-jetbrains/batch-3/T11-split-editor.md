# T11: Split editor

## Task
Open DOT files as editor plus preview, and keep the preview current.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/preview/{DotPreviewEditorProvider.kt,DotPreviewEditor.kt,PreviewTheme.kt}`,
tests, `plugin.xml`

## Reads
`~/git/knowvah/plantuml-plugins/packages/jetbrains` (`PlantUmlPreviewEditorProvider.kt`, `PlantUmlPreviewEditor.kt`),
`packages/vscode/src/preview-manager.ts:118-180`, [parity.md](../parity.md) rows 2, 5, 11,
[decisions.md](../decisions.md) D4

## Interface and notes
- Provider: `accept` = `DotFiles.isDot(file)`; `TextEditorWithPreview` with `HIDE_DEFAULT_EDITOR`; layout
  `SHOW_EDITOR_AND_PREVIEW`, or `SHOW_EDITOR` when the file is 500,000 bytes or more (a pure function
  `initialLayout(byteLength)`; use the constant T17 will also use, put it in `DotFiles` or a small `Limits` object
  now).
- Editor: on `ready`, and 200 ms after the last document change (an `Alarm`, cancel first), keep the text as render N,
  serve it at `/source?id=N`, send `render` with the chosen engine, `renderTimeoutMs()` and `useCurrentColor` read at
  that moment. Keep only the newest text.
- Redraw on `DotSettings.CHANGED`, on `EngineChoice.CHANGED` for this file, and on a theme change
  (`LafManagerListener`): send `theme`, then `render`.
- `PreviewTheme`: the editor's foreground, background, error colours and font as CSS strings; a pure function from
  colours to the message.
- When the preview is hidden (editor-only layout), do not render; render when it is shown.
- `rendered` with `timedOut` is passed to a listener that T20 connects; for now it does nothing.

## Acceptance criteria (write these tests first)
- Given a `.dot` file under 500,000 bytes, when opened, then editor and preview show side by side and the graph is
  drawn (by hand in `runIde`; journal it).
- Given a file of 500,000 bytes or more, when the layout is chosen, then it is editor only.
- Given three document changes within 200 ms, when the alarm fires, then one `render` is sent, with the newest text at
  its `/source` route.
- Given a settings change, an engine change for this file, or a theme change, when it happens, then one new `render`
  is sent.
- Given the editor is closed, when a late `rendered` arrives, then nothing happens and the browser is disposed.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T11): ...`.

**Observability:** N/A beyond T10.
**Rollback:** Reversible. Revert the commit.
