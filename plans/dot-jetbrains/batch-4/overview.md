# Batch 4: Markdown

Issue #109. PR branch `feature/jetbrains-markdown`. Work on `work/jetbrains`.

` ```dot ` fences in the IDE's Markdown preview become diagrams, as in VS Code's Markdown preview.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T14 | [Markdown bridge](T14-markdown-bridge.md) | inline | `packages/jetbrains/src/web/markdown/{bridge.ts,main.ts,fence-info.ts,dot-markdown.css}` and tests, `packages/jetbrains/esbuild.config.mjs` | T2, T3 | [ ] |
| T15 | [Markdown hook](T15-markdown-hook.md) | inline | `packages/jetbrains/src/main/kotlin/com/knowvah/dot/markdown/{DotMarkdownExtension.kt,DotMarkdownResources.kt}`, tests, `packages/jetbrains/src/main/resources/META-INF/dot-markdown.xml`, `plugin.xml`, `build.gradle.kts` | T6, T14 | [ ] |

**After the batch:** Run the gates. Tick T14-T15 in #109. PR 3 from `feature/jetbrains-preview`, one signed commit
holding T14-T15 (`Closes #109`).
