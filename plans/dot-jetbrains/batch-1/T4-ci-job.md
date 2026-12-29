# T4: CI job

## Task
Add a `jetbrains` job to CI that builds the workspace and runs the Gradle checks.

## Writes
`.github/workflows/ci.yml`

## Reads
`.github/workflows/ci.yml` (keep its style: pinned action SHAs with the version in a comment)

## Interface and notes
- Steps: checkout, pnpm, Node 26, `pnpm install --frozen-lockfile`, `pnpm -r build`, JDK 21 (`actions/setup-java`,
  temurin), Gradle's own setup action for caching, then `./gradlew check buildPlugin verifyPluginStructure` in
  `packages/jetbrains`.
- Pin each new action to a full commit SHA with the version in a comment, like the others. Look the SHA up with `gh
  api repos/<owner>/<repo>/git/ref/tags/<tag>`; do not guess one.
- CI has no installed IDE, so the build downloads IC 2026.2 (about 1.2 GB). Cache it (the Gradle action caches
  `~/.gradle`; add the platform plugin's cache folder if it is elsewhere).
- Do not touch the `ci`, `vscode` and `upload-coverage` jobs. `permissions: contents: read` stays.

## Acceptance criteria (write these tests first)
- Given the workflow file, when parsed as YAML, then a `jobs.jetbrains` exists with the steps above, and the three
  existing jobs are byte-identical to `main`.
- Given the same commands run locally, when they finish, then they exit 0.
- Given every `uses:` in the new job, when checked, then it is a 40-character SHA with a version comment.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T4): ...`.

**Observability:** N/A: CI only.
**Rollback:** Reversible. Revert the commit.
