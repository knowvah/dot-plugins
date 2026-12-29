# T23: Verifier and coverage

## Task
Run the plugin verifier against the supported IDEs and hold Kotlin coverage at 90%.

## Writes
`packages/jetbrains/build.gradle.kts`, `.github/workflows/ci.yml`

## Reads
[decisions.md](../decisions.md) D8, D10; the IntelliJ Platform Gradle Plugin docs for `pluginVerification` (fetch
them; do not write the block from memory)

## Interface and notes
- `pluginVerification { ides { ... } }` for 2026.2 and 2026.3 (IC). Fail on compatibility problems and internal API
  use; "obsolete API" (the Markdown extension point) is reported and allowed.
- Kover (the one new Gradle plugin approved): `koverVerify` at 90% lines, leaving out by name the thin classes that
  only hold Swing or JCEF objects (`DotBrowser`, the editors, the configurable's panel). Keep that list short and
  justify each entry in a comment; if a class on it holds logic, move the logic out instead.
- If coverage is under 90%, add tests; do not widen the list to get there.
- CI: add `verifyPlugin koverVerify` to the `jetbrains` job. The verifier downloads IDEs; cache them.

## Acceptance criteria (write these tests first)
- Given `./gradlew verifyPlugin`, when it runs against 2026.2 and 2026.3, then there are no compatibility problems and
  no internal API use.
- Given `./gradlew koverVerify`, when line coverage outside the listed shell classes is under 90%, then it fails
  (prove it once by raising the bound to 100).
- Given the CI file, when read, then the `jetbrains` job runs both tasks.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T23): ...`.

**Observability:** N/A.
**Rollback:** Reversible. Revert the commit.
