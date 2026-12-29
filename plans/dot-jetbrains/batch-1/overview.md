# Batch 1: Scaffold

Issue #106. PR branch `feature/jetbrains-scaffold`. Work on `work/jetbrains`.

A Gradle build and a web package that produce an installable plugin zip, checked in CI. First, make the work branch:
`git fetch origin && git checkout -b work/jetbrains origin/main`.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T1 | [Gradle project](T1-gradle-project.md) | inline | `packages/jetbrains/{build.gradle.kts,settings.gradle.kts,gradle.properties,gradlew,gradlew.bat,.gitignore}`, `packages/jetbrains/gradle/wrapper/*`, `packages/jetbrains/src/main/resources/META-INF/plugin.xml`, root `.gitignore` | - | [x] |
| T2 | [Web package, protocol and host link](T2-web-package.md) | inline | `packages/jetbrains/{package.json,tsconfig.json,esbuild.config.mjs}`, `packages/jetbrains/src/web/{protocol.ts,host.ts,host.test.ts}`, root `pnpm-lock.yaml` | T1 | [x] |
| T3 | [Generated resources in the plugin](T3-generated-resources.md) | inline | `packages/jetbrains/{esbuild.config.mjs,build.gradle.kts}`, `packages/jetbrains/scripts/{textmate-bundle.mjs,textmate-bundle.test.ts}` | T2 | [x] |
| T4 | [CI job](T4-ci-job.md) | inline | `.github/workflows/ci.yml` | T3 | [x] |

**After the batch:** Run the gates. Tick T1-T4 in #106. Go on to batch 2; the PR comes after it.
