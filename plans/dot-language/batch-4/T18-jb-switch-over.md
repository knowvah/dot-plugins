# T18: Switch-over: file type, highlighter, TextMate removed

## Task
Register DOT as a file type with native highlighting, remove everything TextMate, and move the `engine:` warning to the new language. One commit, so highlighting is never missing.

## Writes
`K/lang/{DotFileType.kt,DotSyntaxHighlighter.kt,DotHighlighterFactory.kt}`, `K/diagnostics/EngineConflictAnnotator.kt`, `plugin.xml`, `build.gradle.kts`, `packages/jetbrains/esbuild.config.mjs`, `packages/jetbrains/esbuild.config.test.ts`, `packages/jetbrains/package.json`, tests (`lang/DotHighlightingTest.kt`, `lang/DotFileTypeTest.kt`, `diagnostics/EngineConflictAnnotatorTest.kt`); delete `K/lang/DotTextMateBundleProvider.kt`, `packages/jetbrains/src/main/resources/META-INF/dot-textmate.xml`, `packages/jetbrains/scripts/textmate-bundle.mjs`, `packages/jetbrains/scripts/textmate-bundle.test.ts`, `packages/jetbrains/src/test/kotlin/com/knowvah/dot/lang/DotTextMateBundleProviderTest.kt`

## Reads
`plugin.xml:14-32`, `packages/jetbrains/src/main/resources/META-INF/dot-textmate.xml` (the annotator and the `EngineConflictRefresher` listener move to `plugin.xml`), `build.gradle.kts:80-85,290-350`, `packages/jetbrains/esbuild.config.mjs:1-20,130-138`, `K/lang/DotFiles.kt`, `https://plugins.jetbrains.com/docs/intellij/syntax-highlighting-and-error-highlighting.html`, [decisions.md](../decisions.md#d5-native-highlighting-in-jetbrains)

## Interface and notes
- `DotFileType`: a `LanguageFileType` for `DotLanguage`, extensions `dot` and `gv`, registered with `<fileType>`; the parser definition with `<lang.parserDefinition>`; the highlighter with `<lang.syntaxHighlighterFactory>`. Reuse the plugin's icon or a platform file icon.
- Highlighter: text attribute keys `DOT_KEYWORD`, `DOT_IDENTIFIER`, `DOT_NUMBER`, `DOT_STRING`, `DOT_HTML`, `DOT_COMMENT`, `DOT_OPERATOR`, `DOT_BRACES`, `DOT_BRACKETS`, `DOT_SEMICOLON`, `DOT_COMMA`, `DOT_BAD_CHARACTER`, each falling back to a `DefaultLanguageHighlighterColors` key.
- Remove the optional dependency on `org.jetbrains.plugins.textmate` from `plugin.xml` and `bundledPlugin(...)` from the build; remove the TextMate bundle from `webBundle`'s outputs, the copy into the sandbox, and the build script. Search for `textmate` in any letter case: only the README (T28) may still mention it.
- Register `EngineConflictAnnotator` for language `DOT` and move the `EngineConflictRefresher` listener into `plugin.xml`. The warning, its range and its quick fix must not change (stop condition 7).
- `DotFiles.isDot` stays by name, so the preview and explorer still work when another plugin owns the file type.
- Files with broken syntax now show the parser's errors in the editor. That is intended.

## Acceptance criteria (write these tests first)
- Given files named `a.gv`, `a.dot` and `A.DOT`, then each has the DOT file type; given `a.txt`, then not.
- Given `digraph { a -> b // x\n "s" }`, when highlighted, then `digraph` has the keyword key, `"s"` the string key and `// x` the comment key.
- Given the `engine:` conflict case of the existing annotator test, then the same warning on the same range with the same quick fix.
- Given the built plugin, then `plugin.xml` in the zip has no `textmate`, the zip has no `bundles` folder, and `verifyPlugin` reports both IDEs Compatible.
- Given the existing preview, explorer and Markdown tests, then they pass with no change to what they assert.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T18): ...`. Tick T18 in #137.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
