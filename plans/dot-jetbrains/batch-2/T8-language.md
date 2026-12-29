# T8: Language

## Task
Give `.dot` and `.gv` files the VS Code grammar through the IDE's TextMate support, as an optional dependency.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/lang/{DotFiles.kt,DotTextMateBundleProvider.kt}`, tests,
`packages/jetbrains/src/main/resources/META-INF/dot-textmate.xml`, `plugin.xml`, `build.gradle.kts`

## Reads
[decisions.md](../decisions.md) D3 and "Facts checked" (TextMate), [parity.md](../parity.md) row 1

## Interface and notes
- `plugin.xml`: `<depends optional="true" config-file="dot-textmate.xml">org.jetbrains.plugins.textmate</depends>`.
  `dot-textmate.xml` registers `<bundleProvider implementation="…DotTextMateBundleProvider"/>` under
  `defaultExtensionNs="com.intellij.textmate"`.
- `build.gradle.kts`: `bundledPlugin("org.jetbrains.plugins.textmate")`.
- The provider returns one `PluginBundle("DOT", <plugin folder>/bundles/dot)`. Find the plugin folder from the
  plugin's descriptor (`PluginManagerCore.getPlugin(PluginId.getId("com.knowvah.dot"))?.pluginPath`). If the folder is
  missing, return an empty list and log one warning.
- `DotFiles.isDot(name or file)`: `.dot` or `.gv`, any case. Every later task uses it; nothing else decides what a DOT
  file is.
- Another installed DOT plugin may claim `.dot`. Then its highlighting wins and the rest of this plugin still works by
  file name. Journal what you see if you can test it; do not fight for the file type.

## Acceptance criteria (write these tests first)
- Given `a.DOT`, `b.gv` and `c.txt`, when `isDot` is asked, then true, true, false.
- Given the sandbox IDE (`./gradlew runIde`), when a `.dot` file opens, then keywords, strings and comments are
  coloured, Ctrl+/ adds `//`, and typing `{` adds `}`. Checked by hand; journal it.
- Given the TextMate Bundles plugin disabled in the sandbox, when the IDE starts, then this plugin still loads
  (journal it).
- Given a plugin folder without `bundles/dot`, when the provider is asked, then it returns no bundles.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T8): ...`.

**Observability:** One warning in the IDE log if the bundle folder is missing. No file names.
**Rollback:** Reversible. Revert the commit.
