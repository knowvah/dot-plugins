# Batch 5: Explorer

Issue #110. PR branch `feature/jetbrains-explorer`. Work on `work/jetbrains`.

The large-graph explorer in an editor tab: the viewer, layouts by the chosen engine, and the offers that lead to it.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T16 | [Explorer page](T16-explorer-page.md) | inline | `packages/jetbrains/src/web/explorer/{page.ts,main.ts,layouts.ts,layout-worker.ts,layout-request.ts}` and tests, `packages/jetbrains/esbuild.config.mjs` | T2, T3 | [ ] |
| T17 | [Explorer rules in Kotlin](T17-explorer-rules.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/{ExplorerOffers.kt,ExplorerLog.kt}`, tests | T1 | [ ] |
| T18 | [Explorer tab](T18-explorer-tab.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/{ExplorerVirtualFile.kt,ExplorerEditorProvider.kt,ExplorerEditor.kt,ExplorerService.kt}`, tests, `plugin.xml` | T10, T16, T17 | [ ] |
| T19 | [Explorer behaviour](T19-explorer-behaviour.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/{ExplorerEditor.kt,ExplorerService.kt,LayoutState.kt}`, tests | T7, T18 | [ ] |
| T20 | [Explorer entry points and offers](T20-explorer-entry-points.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/actions/{OpenInExplorerAction.kt,SelectEngineAction.kt}`, `packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/ExplorerOfferNotifier.kt`, `packages/jetbrains/src/main/kotlin/com/knowvah/dot/preview/DotPreviewEditor.kt`, tests, `plugin.xml` | T12, T19 | [ ] |

**After the batch:** Run the gates. Check by hand in `./gradlew runIde`: open a small graph with positions and one
without in the explorer, cancel a layout, change the engine, edit the file and reload, move the controls; journal what
you saw. Tick T16-T20 in #110. PR 4 from `feature/jetbrains-markdown`, one signed commit holding T16-T20 (`Closes
#110`).
