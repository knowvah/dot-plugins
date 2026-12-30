# Batch 4: JetBrains language core

Issue #137. PR 3, branch `feature/dot-language-jetbrains-core`. Work on `work/dot-language`.

DOT becomes a language of its own in JetBrains IDEs: lexer, parser, syntax tree, native highlighting. TextMate goes. T29 runs first: it clears the deprecated calls the Marketplace reported, so the verifier can fail on new ones from here on.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T29 | [Replace the three deprecated calls](T29-deprecated-api.md) | inline | `K/explorer/{ExplorerFile.kt,ExplorerService.kt,ExplorerEditor.kt}`, their tests, `packages/jetbrains/smoke/src/main/kotlin/com/knowvah/dot/smoke/Checks.kt`, `build.gradle.kts` | - | [ ] |
| T16 | [Language, token types, lexer; shared data and fixtures in the build](T16-jb-lexer.md) | inline | `K/lang/{DotLanguage.kt,DotTokenTypes.kt,DotLexer.kt}`, tests (`lang/DotLexerTest.kt`, `lang/SharedFixtures.kt`), `build.gradle.kts` | T3, T29 | [ ] |
| T17 | [Parser, syntax tree, parser definition](T17-jb-parser.md) | inline | `K/lang/{DotParser.kt,DotParserDefinition.kt,DotElementTypes.kt,DotFile.kt}`, `K/psi/*.kt`, tests (`lang/DotParserTest.kt`) | T4, T16 | [ ] |
| T18 | [Switch-over: file type, highlighter, TextMate removed](T18-jb-switch-over.md) | inline | `K/lang/{DotFileType.kt,DotSyntaxHighlighter.kt,DotHighlighterFactory.kt}`, `K/diagnostics/EngineConflictAnnotator.kt`, `plugin.xml`, `build.gradle.kts`, `packages/jetbrains/esbuild.config.mjs`, `packages/jetbrains/esbuild.config.test.ts`, `packages/jetbrains/package.json`, tests (`lang/DotHighlightingTest.kt`, `lang/DotFileTypeTest.kt`, `diagnostics/EngineConflictAnnotatorTest.kt`); delete `K/lang/DotTextMateBundleProvider.kt`, `packages/jetbrains/src/main/resources/META-INF/dot-textmate.xml`, `packages/jetbrains/scripts/textmate-bundle.mjs`, `packages/jetbrains/scripts/textmate-bundle.test.ts`, `packages/jetbrains/src/test/kotlin/com/knowvah/dot/lang/DotTextMateBundleProviderTest.kt` | T17 | [ ] |
| T19 | [Colour settings page, comments, brackets, quotes](T19-jb-editor-basics.md) | inline | `K/lang/{DotColorSettingsPage.kt,DotCommenter.kt,DotBraceMatcher.kt,DotQuoteHandler.kt}`, tests, `plugin.xml` | T18 | [ ] |

The tasks run in the order of the table. Several write the same shared file (`src/index.ts`, `register.ts`, `plugin.xml`): never run two at once.

**After the batch:** Run the gates, the smoke run included, and the Kotlin tests once headless. In `./gradlew runIde`, open a `.dot` file: colours, comment toggle, the preview, the `engine:` warning; journal what you saw. Tick T29, T16-T19 in #137. PR 3: one signed commit holding these five tasks on PR 2 (`Closes #137`).
