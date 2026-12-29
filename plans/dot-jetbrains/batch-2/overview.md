# Batch 2: Language, settings, engine

Issue #107. PR branch `feature/jetbrains-scaffold`. Work on `work/jetbrains`.

The parts every later batch uses: the engine rules, the settings, the remembered engine, and highlighting.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T5 | [Engine rules](T5-engine-rules.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/engine/{Engines.kt,EngineDirective.kt}`, their tests, `packages/jetbrains/src/test/resources/engine-cases.json`, `packages/jetbrains/src/web/engine-cases.test.ts` | T1, T2 | [x] |
| T6 | [Settings](T6-settings.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/settings/{DotSettings.kt,DotConfigurable.kt}`, tests, `plugin.xml` | T5 | [x] |
| T7 | [Remembered engine](T7-remembered-engine.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/engine/{EngineOverrides.kt,EngineChoice.kt}`, tests, `plugin.xml` | T5, T6 | [x] |
| T8 | [Language](T8-language.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/lang/{DotFiles.kt,DotTextMateBundleProvider.kt}`, tests, `packages/jetbrains/src/main/resources/META-INF/dot-textmate.xml`, `plugin.xml`, `build.gradle.kts` | T3 | [x] |

**After the batch:** Run the gates. Tick T5-T8 in #107. When Scott can sign: make `feature/jetbrains-scaffold` from
`origin/main` with one signed commit holding T1-T8 (README, "Commits, branches and pull requests"), push it, open PR 1
(`Closes #106`, `Closes #107`). If he cannot yet, go on to batch 3 and journal that PR 1 waits.
