# T17: Explorer rules in Kotlin

## Task
The two pure parts of the explorer on the Kotlin side: when to offer it, and what to write to the log.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/{ExplorerOffers.kt,ExplorerLog.kt}`, tests

## Reads
`packages/vscode/src/explorer-offer.ts` and its test, `packages/vscode/src/explorer-panel.ts:46-72,99-102`,
[parity.md](../parity.md) rows 22-23 and "Wording to keep" (log lines)

## Interface and notes
- `ExplorerOffers`: a port of `createExplorerOffers`, keyed by file URL, held for the IDE session. `forSize(key,
  byteLength): Boolean`, `forTimeout(key): Boolean`, `opened(key)`. `LARGE_FILE_BYTES = 500_000` is the one constant;
  if T11 put it elsewhere, move it here and point T11 at it.
- `ExplorerLog`: pure functions from a parsed page message to one line, worded as in parity.md
  (`describeReceived(name, bytes, ms)`, `describeResult(name, result)`, `describeLayout(name, layout)`,
  `describeViolation(name, violation)`). Sizes print as VS Code prints them (read its code for the rounding).
- The lines hold a file name, never a path or contents.
- Port VS Code's test cases for both.

## Acceptance criteria (write these tests first)
- Given a file of 500,000 bytes or more, when `forSize` is asked twice, then true once; given a smaller file, then
  false, and a later larger size still gives true.
- Given `opened(file)`, when either offer is asked, then false.
- Given a timeout offer was made, when a size offer is asked for the same file, then false (one offer per file per
  session).
- Given a ready result, when described, then `NAME: ready, N nodes, M edges`; given an error with a position, then
  `NAME: error, line L, column C`; without one, `NAME: error, see the panel`.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T17): ...`.

**Observability:** This task is the log wording. Category `#com.knowvah.dot`.
**Rollback:** Reversible. Revert the commit.
