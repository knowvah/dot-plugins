# T20: Table reader and model in Kotlin

## Task
Read the shared table and messages in Kotlin, and port the model and the name rules.

## Writes
`K/lang/model/{DotTable.kt,DotMessages.kt,DotModel.kt,DotIds.kt,DotPlaces.kt}`, tests

## Reads
`packages/language/src/{table.ts,messages.ts,model.ts,ids.ts}` and their tests (copy the case tables), [contracts.md](../contracts.md#rules-both-editors-follow)

## Interface and notes
- `DotTable`: loaded once from the jar resource `dot-language/dot-table.json`, immutable after load. `DotMessages.message(id, vararg args)` from `messages.json`.
- `DotModel` works on the PSI: graph kind, attribute sites with their place, node occurrences, edge operators; the same shapes as `model.ts`. Cache it per file with the platform's cached-value support, invalidated on change.
- `DotIds`: `idText` and `quoteIfNeeded`, with the same case table as `ids.test.ts`.
- Plain Kotlin where possible: the place and name rules take strings and enums, not PSI, so they test without an IDE.

## Acceptance criteria (write these tests first)
- Given the shared table, when read in Kotlin, then 187 attributes, 63 shapes, 679 x11 colours, and `rankdir` with the same fields as in the TypeScript test.
- Given `message("unknown-attribute", "colour")`, then the same string the TypeScript formatter gives.
- Given the cases of `model.test.ts` (node identity, the four places, ports), then the Kotlin model gives the same answers.
- Given the case table of `ids.test.ts`, then `idText` and `quoteIfNeeded` give the same results.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T20): ...`. Tick T20 in #138.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
