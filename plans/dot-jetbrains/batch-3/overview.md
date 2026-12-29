# Batch 3: Preview

Issue #108. PR branch `feature/jetbrains-preview`. Work on `work/jetbrains`.

A `.dot` or `.gv` file opens with a live preview beside the editor, an engine picker, and the conflict warning.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T9 | [Preview page](T9-preview-page.md) | inline | `packages/jetbrains/src/web/preview/{page.ts,main.ts,render-worker.ts,render-request.ts}` and tests, `packages/jetbrains/esbuild.config.mjs` | T2 | [x] |
| T10 | [Browser plumbing](T10-browser-plumbing.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/web/{PageServer.kt,HostLink.kt,DotBrowser.kt}`, tests | T3, T9 | [x] |
| T11 | [Split editor](T11-split-editor.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/preview/{DotPreviewEditorProvider.kt,DotPreviewEditor.kt,PreviewTheme.kt}`, tests, `plugin.xml` | T7, T10 | [x] |
| T12 | [Select Layout Engine](T12-select-engine.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/actions/SelectEngineAction.kt`, tests, `plugin.xml` | T11 | [x] |
| T13 | [Conflict warning and quick fix](T13-conflict-warning.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/diagnostics/{EngineConflictAnnotator.kt,ClearEngineOverrideFix.kt}`, tests, `dot-textmate.xml` | T12 | [x] |

**After the batch:** Run the gates. Check by hand in `./gradlew runIde`: open a `.dot` file, type, pick an engine,
break the syntax, apply the quick fix; journal what you saw. Tick T9-T13 in #108. PR 2 from
`feature/jetbrains-scaffold`, one signed commit holding T9-T13 (`Closes #108`).
