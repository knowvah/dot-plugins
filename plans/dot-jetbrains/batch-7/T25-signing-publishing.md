# T25: Signing and publishing

## Task
Sign and publish from CI, with a mode that only builds the signed zip for the first upload by hand.

## Writes
`packages/jetbrains/build.gradle.kts`, `.github/workflows/publish-jetbrains.yml`, root `CONTRIBUTING.md`

## Reads
`.github/workflows/publish-vscode.yml` (the pattern: tag or manual run, version check, "already published" is
success), `CONTRIBUTING.md:70-95`, [decisions.md](../decisions.md) D11, D12; the IntelliJ Platform Gradle Plugin docs
for `signing` and `publishing` (fetch them)

## Interface and notes
- `build.gradle.kts`: `signing` from `CERTIFICATE_CHAIN`, `PRIVATE_KEY`, `PRIVATE_KEY_PASSWORD`; `publishing` from
  `PUBLISH_TOKEN`. All four from the environment only. With none set, `buildPlugin` still works.
- Workflow: triggers `workflow_dispatch` (inputs: `package-only`, default true) and tags `dot-jetbrains-v*`.
  Environment `jetbrains-marketplace`. Steps: build the workspace, check that the tag (if any) equals `pluginVersion`,
  `signPlugin`, `verifyPluginSignature`, upload the signed zip as an artifact, and unless `package-only`,
  `publishPlugin`.
- A version the Marketplace already has: report it and succeed, as the VS Code workflow does. Decide it from the
  Marketplace's answer; keep that decision in a small script with a test if it is more than one line.
- Least privilege: `permissions: contents: read`; secrets only in the steps that need them; actions pinned to SHAs.
  Never echo a secret; the logs say only "set" or "not set".
- **Do not run this workflow, create the environment, or create a secret** (README, not allowed). It is checked by
  reading and by a local dry run of the Gradle tasks without secrets.
- `CONTRIBUTING.md`: a section "Releasing the JetBrains plugin" after the VS Code one: version by hand in
  `gradle.properties` and `CHANGELOG.md`; first upload by hand; then the workflow or a tag; how the signing key was
  made (the three `openssl` commands, with no real key material).

## Acceptance criteria (write these tests first)
- Given the workflow run by hand with `package-only`, when read step by step, then it ends with a signed zip as an
  artifact and `publishPlugin` cannot run.
- Given a `dot-jetbrains-v1.0.1` tag and `pluginVersion=1.0.0`, when the version check runs (run its script locally),
  then it fails before signing.
- Given the "already published" answer, when the publish step's script sees it, then it reports it and exits 0.
- Given no signing variables, when `./gradlew buildPlugin` runs locally, then it builds an unsigned zip.
- Given the workflow file, when checked, then every action is a pinned SHA and no secret is printed.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T25): ...`.

**Observability:** The workflow prints the version, the mode, and "set" or "not set" for each secret.
**Rollback:** Reversible. Revert the commit. A published version cannot be withdrawn by a revert, which is why this
task publishes nothing.
