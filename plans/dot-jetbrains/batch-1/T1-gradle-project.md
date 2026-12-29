# T1: Gradle project

## Task
Create the standalone Gradle build for the plugin, copied from the PlantUML plugin's and trimmed: no committed-bundle
hash checks (D7), no Markdown dependency yet. It is not part of `pnpm -r`.

## Writes
`packages/jetbrains/{build.gradle.kts,settings.gradle.kts,gradle.properties,gradlew,gradlew.bat,.gitignore}`,
`packages/jetbrains/gradle/wrapper/*`, `packages/jetbrains/src/main/resources/META-INF/plugin.xml`, root `.gitignore`

## Reads
`~/git/knowvah/plantuml-plugins/packages/jetbrains` (`build.gradle.kts`, `gradle.properties`, `settings.gradle.kts`),
[decisions.md](../decisions.md) D8, D11

## Interface and notes
- Kotlin 2.5.0, Gradle 9.9.4, `org.jetbrains.intellij.platform` 2.20.1, `jvmToolchain(21)`, JUnit 4.13.2. Keep the
  pattern's comments that explain a trap (Kotlin metadata version, `instrumentCode = false`, the download timeouts).
- `gradle.properties`: `pluginGroup=com.knowvah.dot`, `pluginVersion=1.0.0`, `pluginSinceBuild=262`,
  `platformType=IC`, `platformVersion=2026.2` (the pattern's 2025.2 is older than its own floor; do not copy that).
- `plugin.xml`: id `com.knowvah.dot`, name `DOT Preview and Explorer`, vendor `Knowvah, Inc.` with email
  `scott@knowvah.com` and url `https://knowvah.com`, `<depends>com.intellij.modules.platform</depends>` and
  `<depends>com.intellij.modules.jcef</depends>`. A one-paragraph description for now; T24 replaces it.
- `platformLocalPath` from `-P`, `local.properties` or `IDEA_HOME`, as the pattern reads it; log which platform was
  chosen.
- Root `.gitignore`: add `packages/jetbrains/local.properties` and Gradle's folders (`.gradle/`, `build/`,
  `.intellijPlatform/`, `.kotlin/`) under `packages/jetbrains/`. Check `git status` shows none of them.
- Output for later tasks: `rootProject.name = "dot-jetbrains"`; resources under `src/main/resources`; tests under
  `src/test/kotlin`.

## Acceptance criteria (write these tests first)
- Given a checkout with `local.properties`, when `./gradlew buildPlugin` runs, then
  `build/distributions/dot-jetbrains-1.0.0.zip` exists.
- Given the zip, when `./gradlew verifyPluginStructure` runs, then it passes with no errors.
- Given no `local.properties`, no `-PplatformLocalPath` and no `IDEA_HOME`, when Gradle configures, then it logs that
  it will download IC 2026.2 (do not let the download run).

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T1): ...`.

**Observability:** N/A: no observable operations.
**Rollback:** Reversible. Revert the commit.
