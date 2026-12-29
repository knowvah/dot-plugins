# Batch 7: Release and docs

Issue #112. PR branch `feature/jetbrains-release`. Work on `work/jetbrains`.

What the Marketplace needs, what CI needs to publish, and the docs. It ends with the hand-over to Scott.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T23 | [Verifier and coverage](T23-verifier-coverage.md) | inline | `packages/jetbrains/build.gradle.kts`, `.github/workflows/ci.yml` | T22 | [x] |
| T24 | [Listing](T24-listing.md) | inline | `packages/jetbrains/{README.md,CHANGELOG.md,LICENSE,build.gradle.kts}`, `packages/jetbrains/src/main/resources/META-INF/{pluginIcon.svg,pluginIcon_dark.svg}` | T23 | [x] |
| T25 | [Signing and publishing](T25-signing-publishing.md) | inline | `packages/jetbrains/build.gradle.kts`, `.github/workflows/publish-jetbrains.yml`, root `CONTRIBUTING.md` | T24 | [x] |
| T26 | [Docs](T26-docs.md) | inline | root `README.md`, `docs/dot-explorer/{README.md,roadmap.md,design.md}` | T25 | [x] |
| T27 | [Hand-over](T27-hand-over.md) | inline | `plans/dot-jetbrains/README.md` ("Result"), `plans/dot-jetbrains/decision-journal.md` | T26 | [x] |

**After the batch:** Run every gate. Tick T23-T27 in #112. PR 5 from `feature/jetbrains-explorer`, one signed commit
holding T21-T27 (`Closes #111`, `Closes #112`). Then comment the hand-over on #105. Follow the session-end steps in
`~/.claude/docs/reference/autonomous-execution.md`.
