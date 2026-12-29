# T24: Listing

## Task
What a Marketplace visitor sees: README, change log, licence, icons, description and change notes.

## Writes
`packages/jetbrains/{README.md,CHANGELOG.md,LICENSE,build.gradle.kts}`,
`packages/jetbrains/src/main/resources/META-INF/{pluginIcon.svg,pluginIcon_dark.svg}`

## Reads
`packages/vscode/{README.md,CHANGELOG.md,LICENSE}`, `packages/vscode/media/` (the icon), [parity.md](../parity.md)
"Known differences", [decisions.md](../decisions.md) D11 and "Operational answers" (listing),
`~/git/knowvah/plantuml-plugins/packages/jetbrains` (`build.gradle.kts`: description and change notes from files)

## Interface and notes
- README sections: what it does, features, usage, choosing an engine, the explorer, Markdown, settings, limits and
  differences from the VS Code extension (parity.md's list, plus what the journal added), troubleshooting (no JCEF,
  another DOT plugin owning `.dot`, TextMate or Markdown plugin disabled), building, licence. Written for users of the
  plugin, in plain words.
- The description is the README text between `<!-- Plugin description -->` and `<!-- Plugin description end -->`,
  turned to HTML at build time. It starts in English with what the plugin does and names Graphviz. Marketplace rules:
  no "plugin", "IntelliJ" or "JetBrains" in the name; a link to the source.
- Change notes: the `1.0.0` entry of `CHANGELOG.md`.
- Converting Markdown to HTML: use what the pattern uses. If that is a Gradle plugin or library not on the approved
  list, write the description section in simple Markdown and convert it with a few lines of Kotlin in the build file
  instead; do not add a dependency.
- `LICENSE`: MIT, as `packages/vscode/LICENSE`; the README says the engine and the grammar are under EPL-2.0 and
  points to `THIRD_PARTY_NOTICES.txt` in the plugin.
- Icons: 40 by 40 SVG, under 3 kB each, a light and a dark one, drawn from the VS Code extension's icon idea.
- No screenshots are required for the first upload; say in the hand-over (T27) that Scott can add them on the
  Marketplace page.

## Acceptance criteria (write these tests first)
- Given the built plugin, when its descriptor is read, then the description is the README's marked section, starts
  with what the plugin does, names Graphviz, and the change notes are the 1.0.0 entry.
- Given the two icons, when checked, then each is a 40 by 40 SVG under 3 kB.
- Given the README, when read, then it has every section listed above.
- Given `./gradlew verifyPluginStructure`, when it runs, then it reports no listing problems.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T24): ...`.

**Observability:** N/A.
**Rollback:** Reversible. Revert the commit.
