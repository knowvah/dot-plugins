# T22: Four attribute inspections with the "did you mean" fix

## Task
Unknown attribute, attribute on the wrong element, invalid value and invalid colour, as four inspections.

## Writes
`K/inspections/{DotUnknownAttributeInspection.kt,DotMisplacedAttributeInspection.kt,DotInvalidValueInspection.kt,DotInvalidColorInspection.kt,DotChecks.kt,DotDistance.kt}`, `packages/jetbrains/src/main/resources/inspectionDescriptions/{DotUnknownAttribute,DotMisplacedAttribute,DotInvalidValue,DotInvalidColor}.html`, tests, `plugin.xml`

## Reads
`packages/language/src/{diagnostics.ts,distance.ts}` and their tests, [contracts.md](../contracts.md#rules-both-editors-follow)

## Interface and notes
- `DotChecks.kt`: the rules as plain functions over the model and the table (no PSI), mirroring `diagnostics.ts`. The inspections are thin: they call a rule and register its findings.
- `DotDistance.kt`: the same distance and tie-break as `distance.ts`, with its case table.
- Levels: unknown and misplaced `WEAK WARNING`; invalid value and invalid colour `WARNING`.
- The unknown-attribute fix reuses `DotReplaceTextFix`.
- There is no setting like `dot.validate.unknownAttributes`: turning the inspection off is the switch. Cases with `options.unknownAttributes: false` run with that inspection disabled.

## Acceptance criteria (write these tests first)
- Given every case in `fixtures/diagnostics`, with the five inspections on (and the unknown-attribute one off where the case says so), then code, level, range, message and fix of every problem equal the expected list.
- Given `digraph { a [colour=red] }`, when the fix is applied, then the text is `digraph { a [color=red] }`.
- Given `center=yes`, `shape=BOX` and a file that sets `colorscheme`, then no problem from these inspections.
- Given each of the four, then it has a description file and is listed under the group DOT at its level.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T22): ...`. Tick T22 in #138.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
