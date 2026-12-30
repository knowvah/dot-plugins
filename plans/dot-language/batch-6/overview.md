# Batch 6: JetBrains navigation and 1.1.0

Issue #139. PR 4, branch `feature/dot-language-jetbrains`. Work on `work/dot-language`.

Folding, the structure view and node navigation; the checks in a real IDE; the documents and the version.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T25 | [Folding and structure view](T25-jb-structure.md) | inline | `K/structure/{DotFoldingBuilder.kt,DotStructureViewFactory.kt,DotStructureElement.kt,DotOutline.kt}`, tests, `plugin.xml` | T8, T20 | [x] |
| T26 | [Go to, find usages, rename for nodes](T26-jb-navigation.md) | inline | `K/navigation/{DotNodeReference.kt,DotFindUsagesProvider.kt,DotRefactoringSupport.kt,DotNamesValidator.kt,DotIdManipulator.kt,DotElementFactory.kt}`, `K/psi/DotNodeId.kt` (and the id class it needs), tests, `plugin.xml` | T9, T20 | [x] |
| T27 | [Smoke checks and the speed check](T27-jb-smoke-speed.md) | inline | `packages/jetbrains/smoke/src/main/kotlin/com/knowvah/dot/smoke/{Checks.kt,SmokeRun.kt,LanguageChecks.kt}`, `packages/jetbrains/smoke/src/test/kotlin/com/knowvah/dot/smoke/JudgeTest.kt`, `packages/jetbrains/smoke/fixtures/*`, `packages/jetbrains/src/test/kotlin/com/knowvah/dot/lang/DotSpeedTest.kt` | T22, T23 | [x] |
| T28 | [1.1.0: documents, notices, how to regenerate](T28-jb-release.md) | inline | `packages/jetbrains/{README.md,CHANGELOG.md,gradle.properties,esbuild.config.mjs}`, `plugin.xml`, `build.gradle.kts`, root `README.md`, `CONTRIBUTING.md`, `plans/dot-language/parity.md` | T24, T25, T26, T27 | [x] |

The tasks run in the order of the table. Several write the same shared file (`src/index.ts`, `register.ts`, `plugin.xml`): never run two at once.

**After the batch:** Run every gate, and the Kotlin tests once headless. Tick T25-T28 in #139. Write the PR script for every PR not yet cut (README, "Commits, branches and pull requests"); PR 4 is one signed commit holding T20-T28 on PR 3 (`Closes #138`, `Closes #139`). Then write "Result" at the bottom of the README, comment the hand-over on #133, and follow the session-end steps in `~/.claude/docs/reference/autonomous-execution.md`.
