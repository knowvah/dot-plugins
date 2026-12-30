# T29: Replace the three deprecated calls

## Task
Remove the deprecated API calls the Marketplace verifier reported for 1.0.0, and make the build fail on new ones.

## Writes
`K/explorer/{ExplorerFile.kt,ExplorerService.kt,ExplorerEditor.kt}`, their tests, `packages/jetbrains/smoke/src/main/kotlin/com/knowvah/dot/smoke/Checks.kt`, `build.gradle.kts`

## Reads
`K/explorer/ExplorerFile.kt:20-30`, `K/explorer/ExplorerService.kt:10-20`, `K/explorer/ExplorerEditor.kt:158-170`, `packages/jetbrains/smoke/src/main/kotlin/com/knowvah/dot/smoke/Checks.kt:16-18`, `build.gradle.kts:220-245` (the verifier's failure levels), the journal row of 2026-12-29 on T29

## Interface and notes
- The Marketplace reported, for 1.0.0: `ReadAction.compute(ThrowableComputable)`, `FileEditorManager.openFile(VirtualFile, boolean)`, `Disposer.isDisposed(Disposable)`; 2 of them on 2026.2.7, all 3 on 2026.3.2. Run `./gradlew verifyPlugin` first and read its report to see which is which.
- A replacement must exist in 2026.2, the oldest supported IDE and the one the plugin compiles against. Read the deprecation note in the platform source for each (the `@deprecated` text names the replacement). If one has no replacement in 2026.2, keep the old call, do not add the failure levels, journal it and tell Scott (README, push forward).
- `Disposer.isDisposed(this)`: the editor can keep its own flag, set in `dispose()`, and pass that as the expiry condition.
- Then add `FailureLevel.DEPRECATED_API_USAGES` and `FailureLevel.SCHEDULED_FOR_REMOVAL_API_USAGES` to `failureLevel`, and update the comment above it. Experimental API stays allowed: `MarkdownHtmlPanel.getBrowserPipe()` is the only way found to tell an open Markdown preview that settings changed.
- The smoke project is not shipped, but fix its `openFile(file, true)` the same way so the two do not drift.
- Behaviour must not change (stop condition 7).

## Acceptance criteria (write these tests first)
- Given `./gradlew verifyPlugin`, then both IDEs report Compatible, with 0 deprecated API usages and 1 experimental (`getBrowserPipe`).
- Given a deprecated platform call added to the plugin, when `verifyPlugin` runs, then the build fails (check once by hand, journal it, and take the call out again).
- Given the explorer's existing tests and `./gradlew smokeTest`, then they pass with no change to what they assert.
- Given an explorer tab that is closed while its file is still being read, then the read's result is dropped, as before.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `fix(T29): ...`. Tick T29 in #137.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
