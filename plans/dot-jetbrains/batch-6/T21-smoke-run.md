# T21: Smoke run

## Task
A Gradle task that starts a sandbox IDE with the plugin, drives it through the preview and the explorer, and fails if
a check fails.

## Writes
`packages/jetbrains/smoke/**`, `packages/jetbrains/{settings.gradle.kts,build.gradle.kts}`,
`packages/jetbrains/src/test/resources/fixtures/*`; and, only for a read-only accessor if one is needed,
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/preview/DotPreviewEditor.kt` and
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/ExplorerEditor.kt`

## Reads
[spike/](../spike/) (it did exactly this: a plugin that runs on start, records results as JSON and exits the IDE),
[decisions.md](../decisions.md) D10

## Interface and notes
- `smoke/` is a second Gradle project with its own small plugin (`com.knowvah.dot.smoke`) that depends on
  `com.knowvah.dot`. `./gradlew smokeTest` installs both into a sandbox, starts the IDE with a temporary project
  holding the fixtures, waits for the result file, and fails on any failed check or after a time limit (5 minutes).
  The IDE must always be closed, also on failure.
- The smoke plugin needs facts from the main plugin (did the preview draw, what did the explorer report). Get them
  from what already exists: the last `rendered` message kept by the preview editor and `LayoutState`, read through the
  editors. If a small read-only accessor is needed in `DotPreviewEditor` or `ExplorerEditor`, add it with a test and
  say so in the journal.
- Fixtures (small, written by hand, nothing copied from real data): `small.dot` without positions, `positioned.gv`
  with `pos` on every node, `broken.dot` with a syntax error, `engine.dot` with `// engine: neato`.
- Checks: preview of `small.dot` reports `ok`; preview of `broken.dot` reports not ok; explorer of `positioned.gv`
  reports ready with the right counts; explorer of `small.dot` reports a layout `done` and then ready; `engine.dot` is
  drawn with `neato`.
- Nothing of `smoke/` may ship: assert it on the zip.
- Results go to `build/smoke/result.json` and are printed, one line per check.

## Acceptance criteria (write these tests first)
- Given `./gradlew smokeTest`, when it runs, then a sandbox IDE opens the fixtures, the five checks pass, the IDE
  exits and the task succeeds.
- Given a check that fails (prove it once by breaking a fixture's expectation), when it runs, then the task fails and
  names the check.
- Given the shipped zip, when its entries are listed, then none comes from `smoke/` or the fixtures.
- Given the IDE hangs, when 5 minutes pass, then the task ends the IDE and fails.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T21): ...`.

**Observability:** The result file and one printed line per check. Fixture names only.
**Rollback:** Reversible. Revert the commit.
