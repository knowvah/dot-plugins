# Batch 2: Language package: analysis

Issue #135. PR 1, branch `feature/dot-language-core`. Work on `work/dot-language`.

Every question an editor asks gets an answer from the package, and every answer gets fixture cases that the Kotlin port will have to pass unchanged.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T6 | [The six checks, their fixes, and the speed test](T6-diagnostics.md) | inline | `packages/language/src/{diagnostics.ts,diagnostics.test.ts,distance.ts,distance.test.ts,speed.test.ts,index.ts}`, `packages/language/fixtures/diagnostics/*`, `packages/language/data/messages.json` | T5 | [x] |
| T7 | [Completion](T7-completion.md) | inline | `packages/language/src/{completion.ts,completion.test.ts,index.ts}`, `packages/language/fixtures/completion/*` | T5 | [x] |
| T8 | [Outline and folds](T8-outline-folds.md) | inline | `packages/language/src/{outline.ts,outline.test.ts,folding.ts,folding.test.ts,index.ts}`, `packages/language/fixtures/structure/*` | T5 | [x] |
| T9 | [Node occurrences and rename](T9-nodes.md) | inline | `packages/language/src/{nodes.ts,nodes.test.ts,index.ts}`, `packages/language/fixtures/nodes/*` | T5 | [x] |
| T10 | [Hover facts and colours](T10-hover-colors.md) | inline | `packages/language/src/{hover.ts,hover.test.ts,colors.ts,colors.test.ts,index.ts}`, `packages/language/fixtures/hover/*`, `packages/language/fixtures/colors/*` | T5 | [x] |

The tasks run in the order of the table. Several write the same shared file (`src/index.ts`, `register.ts`, `plugin.xml`): never run two at once.

**After the batch:** Run the gates. Tick T6-T10 in #135. PR 1 can now be cut: one signed commit holding T1-T10 on `origin/main` (`Closes #134`, `Closes #135`). See README, "Commits, branches and pull requests".
