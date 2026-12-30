# T27: Smoke checks and the speed check

## Task
Check the language features in a real IDE, and that a large file stays fast.

## Writes
`packages/jetbrains/smoke/src/main/kotlin/com/knowvah/dot/smoke/{Checks.kt,SmokeRun.kt,LanguageChecks.kt}`, `packages/jetbrains/smoke/src/test/kotlin/com/knowvah/dot/smoke/JudgeTest.kt`, `packages/jetbrains/smoke/fixtures/*`, `packages/jetbrains/src/test/kotlin/com/knowvah/dot/lang/DotSpeedTest.kt`

## Reads
`packages/jetbrains/smoke/src/main/kotlin/com/knowvah/dot/smoke/{Checks.kt,SmokeRun.kt,Judge.kt}` (how a check is written and judged), `packages/language/src/speed.test.ts`

## Interface and notes
- Three new smoke checks, in a new file `LanguageChecks.kt`: a `.gv` file's language is `DOT` and its first keyword has the DOT keyword attribute; a file with `--` in a digraph has an error at the operator after highlighting; completion after `shape=` offers `box`.
- They run in the IDE the smoke run already starts. Keep the added time under 30 s, and close what the run opens.
- `DotSpeedTest`: generate the same 500,000-byte graph as `speed.test.ts` (same generator rules, not the same file), then lex, parse, build the model and run the five checks' plain functions. Assert 1,000 ms; journal the number. No real graph is used.
- Read the platform's own large-file limit (the registry or property the current SDK names) and journal its value; say in the journal what the IDE does above it.

## Acceptance criteria (write these tests first)
- Given `./gradlew smokeTest`, then the three new checks pass with the checks that were there before.
- Given the judge's unit tests, then a missing keyword attribute, a missing error and a missing `box` each fail their check.
- Given the generated 500,000-byte graph, when lexed, parsed and checked in Kotlin, then under 1,000 ms, and the journal has the number.
- Given the journal, then it has the platform's large-file limit and what happens above it.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T27): ...`. Tick T27 in #139.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
