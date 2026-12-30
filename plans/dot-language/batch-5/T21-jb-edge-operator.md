# T21: Edge operator inspection with its fix; the diagnostics runner

## Task
The first inspection, its quick fix, and the test runner that holds every inspection to the shared diagnostics fixtures.

## Writes
`K/inspections/{DotInspection.kt,DotEdgeOperatorInspection.kt,DotReplaceTextFix.kt}`, `packages/jetbrains/src/main/resources/inspectionDescriptions/DotEdgeOperator.html`, tests (`inspections/SharedDiagnostics.kt`, `inspections/DotEdgeOperatorInspectionTest.kt`), `plugin.xml`

## Reads
`packages/language/src/diagnostics.ts`, [decisions.md](../decisions.md#d6-levels-and-switches), `https://plugins.jetbrains.com/docs/intellij/code-inspections.html`, `https://plugins.jetbrains.com/docs/intellij/quick-fix.html` (or the page the index names for quick fixes)

## Interface and notes
- `<localInspection>` needs `language="DOT"`, `implementationClass`, `shortName`, `displayName`, `groupName="DOT"`, `enabledByDefault="true"` and `level`; and a description file `inspectionDescriptions/<shortName>.html`.
- `DotInspection`: a small base class holding what the five share (visiting a DOT file, registering a problem from a message id, a range and an optional fix).
- Level `ERROR`. Message from `DotMessages`, the same ids as TypeScript.
- `DotReplaceTextFix(title, text)`: replaces the problem's range. Use the quick-fix form the current SDK documentation recommends (fetch it); it must work in batch mode and in preview.
- `SharedDiagnostics.kt` (test helper): for a case of `fixtures/diagnostics`, enable given inspections, run highlighting, and compare code, level, range, message and fix with the expected entries of the codes under test. Syntax entries (`code: syntax`) are compared by start only.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/diagnostics` that expects `edge-operator`, when the inspection runs, then the same range and message, at error level.
- Given `digraph { a -- b }`, when the fix is applied, then the text is `digraph { a -> b }`.
- Given the inspection is disabled in the profile, then no `edge-operator` problem.
- Given the plugin, then the inspection appears under the group DOT with a description.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T21): ...`. Tick T21 in #138.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
