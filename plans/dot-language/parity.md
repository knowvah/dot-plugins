# Parity of the DOT language features: dot-vscode 1.10.0 and dot-jetbrains 1.1.0

Each feature exists twice: in TypeScript (`packages/language/src`, wired into VS Code by
`packages/vscode/src/language`) and in Kotlin (`K/` is
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/`). A row names the two, and what holds them to the same
answers. The fixture kinds are folders of `packages/language/fixtures`; both test suites read the same files.
[decisions.md](decisions.md#d8-what-parity-means) says what "the same" means for each feature.

When a row and the code disagree, the code wins: read the file.

| # | Feature | TypeScript | Kotlin | Held together by | Known differences |
|---|---|---|---|---|---|
| 1 | Tokens | `tokenize` in `lexer.ts` | `DotScanner` in `K/lang/DotLexer.kt` | Fixture kind `tokens` (16 cases) | None. The colours on top of the tokens differ on purpose: a TextMate grammar and the VS Code theme there, `DotSyntaxHighlighter` and the IDE's colour scheme here |
| 2 | Syntax errors | `parse` in `parser.ts` | `DotParser` in `K/lang/DotParser.kt` | Fixture kind `syntax` (63 cases): whether there is an error, and where the first starts. In TypeScript, a test also holds the parser to dot-engine | The wording of an error. Each editor words its own |
| 3 | Names and quotes | `idText`, `isHtmlId`, `quoteIfNeeded` in `ids.ts` | `DotIds` in `K/lang/model/DotIds.kt` | The case tables of `ids.test.ts`, copied into `DotIdsTest` | None |
| 4 | The model: attribute sites, nodes, edge operators, clusters | `buildModel` in `model.ts` | `DotModel` in `K/lang/model/DotModel.kt` | No kind of its own: every kind below reads it. Once compared on 5,000 generated texts (journal, T20) | The Kotlin model does not hold the tree; functions that need it take it beside the model |
| 5 | The attribute table | `table`, `attribute` in `table.ts` | `DotTable` in `K/lang/model/DotTable.kt` | One file read by both: `packages/language/data/dot-table.json` | None |
| 6 | Messages of the checks | `message` in `messages.ts` | `DotMessages` in `K/lang/model/DotMessages.kt` | One file read by both: `packages/language/data/messages.json` | Texts outside the file are per editor: inspection names, completion type texts, "node" in Find Usages, "Change Color" |
| 7 | Check: wrong edge operator | `diagnose` in `diagnostics.ts` | `edgeOperatorFindings`, `DotEdgeOperatorInspection` in `K/inspections/` | Fixture kind `diagnostics` (35 cases): code, level, range, message, fix | See the three notes on checks below the table |
| 8 | Check: unknown attribute | `diagnose` | `unknownAttributeFindings` in `K/inspections/DotChecks.kt`, `DotUnknownAttributeInspection` | `diagnostics`; the distance rule by the tables of `distance.test.ts` | The level is called Information in VS Code and Weak warning in JetBrains |
| 9 | Check: attribute on the wrong element | `diagnose` | `misplacedAttributeFindings`, `DotMisplacedAttributeInspection` | `diagnostics` | As row 8 |
| 10 | Check: invalid value | `diagnose` | `invalidValueFindings`, `DotInvalidValueInspection` | `diagnostics` | None beyond the notes |
| 11 | Check: invalid colour | `diagnose`, `colorForm` in `color-forms.ts` | `invalidColorFindings`, `K/lang/model/DotColorForms.kt`, `DotInvalidColorInspection` | `diagnostics` | None beyond the notes |
| 12 | Completion | `completionsAt` in `completion.ts` | `completionsAt` in `K/completion/DotCompletions.kt`, `DotCompletionContributor`, `DotCompletionAutoPopup` | Fixture kind `completion` (55 cases): the set of suggestions at a cursor | Each editor filters by what is typed and orders the list itself. Both open the list after `=`, `[`, `,`, `:`, `->` and `--` |
| 13 | Outline | `outline` in `outline.ts` | `outline` in `K/structure/DotOutline.kt`, `DotStructureViewFactory`, `DotStructureElement` | Fixture kind `structure` (14 cases): kind, name, ranges, children | In JetBrains the file is the root of the Structure view, and entries can be sorted by name |
| 14 | Folding | `folds` in `folding.ts` | `folds` in `K/structure/DotOutline.kt`, `DotFoldingBuilder` | `structure`: the line pairs | JetBrains shows `{...}`, `[...]` and `/*...*/` for a folded region |
| 15 | Nodes: go to, find, highlight | `occurrencesAt` in `nodes.ts` | `occurrencesAt`, `DotNodeReference`, `DotNodeReferenceSearch`, `DotTargetElementEvaluator` in `K/navigation/`, `K/psi/DotNodeId.kt` | Fixture kind `nodes` (25 cases): the name and its places | Find Usages lists the uses apart from the first place, which it shows as what was searched. On the first place, Go to Declaration offers the usages, as the IDE does for every declaration. Between two names that touch, Go to Declaration follows the IDE's own rule for the cursor; Find Usages and Rename follow the contract |
| 16 | Nodes: rename | `renameEdits` in `nodes.ts` | `DotNodeId.setName`, `DotElementFactory`, `DotIdManipulator`, `DotNamesValidator`, `DotRefactoringSupport` | `nodes`: the text after the rename (`<case>.after.gv`) | The Rename dialog drops spaces at the start and the end of the new name. A refused name is worded by the IDE |
| 17 | Attribute documentation | `hoverAt`, `docsUrl` in `hover.ts` | `hoverAt`, `docsUrl`, `hoverHtml` in `K/lang/model/DotHover.kt`, `DotDocumentationProvider` | Fixture kind `hover` (13 cases): the facts and the link | The markup. The language is VS Code's display language there and the IDE's language here. In both, a language tag the list does not have gets English: `nb` is not `no` |
| 18 | Colour swatches and the picker | `colorsIn`, `colorOf`, `colorText` in `colors.ts` | The same three in `K/lang/model/DotColors.kt`, `DotColorProvider` in `K/lang/` | Fixture kind `colors` (12 cases): ranges and RGBA; the text the picker writes by the tables of `colors.test.ts` | A list such as `"red:blue"` gets a swatch per colour in VS Code and none in JetBrains, which draws one swatch per token. The swatch is in the gutter |
| 19 | The size limit | `isWithinLimit` in `packages/vscode/src/language/limits.ts`: 2,500,000 bytes | The platform's limit, `idea.max.intellisense.filesize`: 2,560,000 bytes | Nothing: two limits | Above the limit VS Code offers nothing; JetBrains opens the file as plain text and keeps the token colours |
| 20 | Speed | `speed.test.ts`: 34 ms for 500,000 bytes | `DotSpeedTest`: 112 ms, best of ten runs under load | The same generator rules; target 150 ms | A virtual machine is slow on its first runs (700 to 830 ms) |
| 21 | Comment toggle, bracket pairs, quotes | `packages/vscode/language-configuration.json` | `DotCommenter`, `DotBraceMatcher`, `DotQuoteHandler` in `K/lang/` | Nothing shared: tests on each side | VS Code closes `(` with `)`; JetBrains does not, since 1.1.0. DOT has no parentheses |

## The three notes on checks

- **Turning a check off.** VS Code has two settings, `dot.validate.enabled` and `dot.validate.unknownAttributes`.
  JetBrains has one inspection per check under Settings, Editor, Inspections, DOT. Syntax errors cannot be turned
  off in JetBrains.
- **When checks run.** VS Code runs them 200 ms after typing stops. JetBrains runs them with its own highlighting.
- **Quick fixes.** The text a fix writes is the same. JetBrains also offers to fix every problem of the kind in
  the file.

## Not compared by a shared fixture

- The cursor rule of the IDE for Go to Declaration (row 15).
- What either editor looks like in a window. No test in this mission looks at a window: the VS Code suite and the
  JetBrains smoke run ask the editor what it shows.
- Texts that only one editor has (row 6). They are English in both; issue #141 is about translating the plugins.
