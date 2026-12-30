# Batch 5: JetBrains checks and completion

Issue #138. PR 4, branch `feature/dot-language-jetbrains`. Work on `work/dot-language`.

The Kotlin model and the features that need it first: five inspections with their fixes, completion, hover and colour swatches. Each passes the fixtures its TypeScript twin wrote.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T20 | [Table reader and model in Kotlin](T20-jb-model.md) | inline | `K/lang/model/{DotTable.kt,DotMessages.kt,DotModel.kt,DotIds.kt,DotPlaces.kt}`, tests | T2, T5, T17 | [x] |
| T21 | [Edge operator inspection with its fix; the diagnostics runner](T21-jb-edge-operator.md) | inline | `K/inspections/{DotInspection.kt,DotEdgeOperatorInspection.kt,DotReplaceTextFix.kt}`, `packages/jetbrains/src/main/resources/inspectionDescriptions/DotEdgeOperator.html`, tests (`inspections/SharedDiagnostics.kt`, `inspections/DotEdgeOperatorInspectionTest.kt`), `plugin.xml` | T6, T20 | [x] |
| T22 | [Four attribute inspections with the "did you mean" fix](T22-jb-attribute-inspections.md) | inline | `K/inspections/{DotUnknownAttributeInspection.kt,DotMisplacedAttributeInspection.kt,DotInvalidValueInspection.kt,DotInvalidColorInspection.kt,DotChecks.kt,DotDistance.kt}`, `packages/jetbrains/src/main/resources/inspectionDescriptions/{DotUnknownAttribute,DotMisplacedAttribute,DotInvalidValue,DotInvalidColor}.html`, tests, `plugin.xml` | T21 | [x] |
| T23 | [Completion](T23-jb-completion.md) | inline | `K/completion/{DotCompletionContributor.kt,DotCompletions.kt}`, tests, `plugin.xml` | T7, T20 | [x] |
| T24 | [Hover documentation and colour swatches](T24-jb-hover-colors.md) | inline | `K/documentation/DotDocumentationProvider.kt`, `K/lang/DotColorProvider.kt`, `K/lang/model/{DotHover.kt,DotColors.kt}`, tests, `plugin.xml` | T10, T20 | [x] |

The tasks run in the order of the table. Several write the same shared file (`src/index.ts`, `register.ts`, `plugin.xml`): never run two at once.

**After the batch:** Run the gates. Tick T20-T24 in #138. No PR yet: PR 4 also holds batch 6.
