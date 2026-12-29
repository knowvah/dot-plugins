# Batch 6: Real-IDE checks

Issue #111. PR branch `feature/jetbrains-release`. Work on `work/jetbrains`.

A run in a real IDE that fails when the preview, the explorer or the Markdown preview stops working, or the explorer
is slow.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T21 | [Smoke run](T21-smoke-run.md) | inline | `packages/jetbrains/smoke/**`, `packages/jetbrains/{settings.gradle.kts,build.gradle.kts}`, `packages/jetbrains/src/test/resources/fixtures/*`; and, only for a read-only accessor if one is needed, `packages/jetbrains/src/main/kotlin/com/knowvah/dot/preview/DotPreviewEditor.kt` and `packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/ExplorerEditor.kt` | T20 | [x] |
| T22 | [Markdown and speed checks, CI trial](T22-markdown-speed-ci.md) | inline | `packages/jetbrains/smoke/**`, `.github/workflows/ci.yml` | T21 | [x] |

**After the batch:** Run the gates, now with `./gradlew smokeTest`. Tick T21-T22 in #111. Go on to batch 7; the PR
comes after it.
