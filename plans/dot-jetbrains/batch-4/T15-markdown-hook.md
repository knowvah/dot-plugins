# T15: Markdown hook

## Task
Load the bridge and its styles into the Markdown plugin's preview, as an optional dependency, and keep its settings
current.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/markdown/{DotMarkdownExtension.kt,DotMarkdownResources.kt}`,
tests, `packages/jetbrains/src/main/resources/META-INF/dot-markdown.xml`, `plugin.xml`, `build.gradle.kts`

## Reads
`~/git/knowvah/plantuml-plugins/packages/jetbrains` (`markdown/PlantUmlBrowserExtension.kt`,
`markdown/PlantUmlResourceProvider.kt`, its test, and the Markdown lines in `plugin.xml` and `build.gradle.kts`),
[decisions.md](../decisions.md) D6 and "Facts checked" (Markdown)

## Interface and notes
- **First step, before any other code:** with a throwaway extension that only loads a script, open a Markdown file in
  `runIde` holding a fence with info `dot engine=neato` and one with `dot no-render`, and read the class the preview
  gives each `<code>`. Journal them. If they are not `language-dot-engine=neato` and `language-dot-no-render`, stop
  (README stop 5).
- `plugin.xml`: `<depends optional="true" config-file="dot-markdown.xml">org.intellij.plugins.markdown</depends>`;
  `build.gradle.kts`: `bundledPlugin("org.intellij.plugins.markdown")`.
- `DotMarkdownExtension` implements `MarkdownBrowserPreviewExtension` and its `Provider`: scripts `markdown.js` (and a
  small settings script if needed), styles `dot-markdown.css`. `DotMarkdownResources` is the `ResourceProvider`: it
  serves only those names, from `/web/` on the classpath, and declines every other name.
- Settings reach the page as `window.dotMarkdownSettings` (served as a generated script resource, so no inline script
  is needed), and as a `dot.settings` message through `panel.browserPipe` on `DotSettings.CHANGED`. The pipe is
  experimental and may be null: then the new settings apply when the preview is next opened; journal which it is.
- The extension point is marked obsolete, not internal. If the verifier (T23) objects to more than "obsolete", that is
  README stop 6.
- Check the preview's own content policy lets the SVG's inline `style` attributes through; the PlantUML plugin has the
  same need. If not, stop: do not loosen anything by other means.

## Acceptance criteria (write these tests first)
- Given a Markdown file with a `dot` fence, when its preview opens in the sandbox IDE, then the diagram shows (by
  hand; journal it; T22 automates it).
- Given the Markdown plugin disabled in the sandbox, when the IDE starts, then this plugin loads and the DOT preview
  works.
- Given a resource name that is not ours, or one with `..`, when the provider is asked, then it declines.
- Given `defaultEngine` is `neato` and `useCurrentColor` is true, when the settings script is made, then it sets
  exactly those two values, as JSON.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T15): ...`.

**Observability:** One info line when the extension is first used. No file contents.
**Rollback:** Reversible. Revert the commit.
