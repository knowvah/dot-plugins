# Mission: dot-jetbrains, a JetBrains plugin that matches dot-vscode

**Before anything else, read `~/.claude/docs/reference/autonomous-execution.md` in full.** Read it, this file and
`decision-journal.md` again after every compaction.

## Objective

A new plugin in `packages/jetbrains`, "DOT Preview and Explorer" (`com.knowvah.dot`, 1.0.0), that does what
`packages/vscode` 1.9.0 does, feature for feature, on JetBrains IDEs 2026.2 and later, and is ready to sign and
publish on JetBrains Marketplace. **A VS Code feature that is missing is a bug, not a simplification.** The list is
in [parity.md](parity.md).

**Out of scope:** changes to dot-engine or to the source of `core`, `explorer`, `markdown-it`, `vscode` or any other
existing package; IDEs before 2026.2; JetBrains remote development; publishing, tagging and merging (Scott does these).

## Status

Tracking: epic [#105](https://github.com/knowvah/dot-plugins/issues/105). Tick a task's box in its batch issue when the
task is done, and comment there when a stop condition is hit.

| Batch | Tasks | Issue | PR branch (each starts from the one above; the first from `main`) | PR | Done |
|---|---|---|---|---|---|
| [1 Scaffold](batch-1/overview.md) | T1-T4 | #106 | `feature/jetbrains-scaffold` | | [x] |
| [2 Language, settings, engine](batch-2/overview.md) | T5-T8 | #107 | same | | [x] |
| [3 Preview](batch-3/overview.md) | T9-T13 | #108 | `feature/jetbrains-preview` | | [x] |
| [4 Markdown](batch-4/overview.md) | T14-T15 | #109 | `feature/jetbrains-markdown` | | [x] |
| [5 Explorer](batch-5/overview.md) | T16-T20 | #110 | `feature/jetbrains-explorer` | | [ ] |
| [6 Real-IDE checks](batch-6/overview.md) | T21-T22 | #111 | `feature/jetbrains-release` | | [ ] |
| [7 Release and docs](batch-7/overview.md) | T23-T27 | #112 | same | | [ ] |

All tasks inline and in order. Nothing runs in parallel: the tasks share `plugin.xml` and the build files.

In the task files, a bare `plugin.xml`, `dot-textmate.xml`, `dot-markdown.xml` or `build.gradle.kts` is the one in
`packages/jetbrains` (`src/main/resources/META-INF/` for the XML files). "Tests" for a Kotlin file are in the same
package under `packages/jetbrains/src/test/kotlin`; for a TypeScript file, `<name>.test.ts` beside it.

## Commits, branches and pull requests

- **Work branch:** `work/jetbrains`, from `origin/main`, local only. **Never push it.** One unsigned commit per task,
  `feat(T3): ...`, with the trailer `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- **PR branches:** made only when Scott is at the keyboard, because signing needs a touch of his key. Each gets
  **one signed commit** (`git commit -S`) with the tree of its last task and the task list in the body:
  `git checkout -b <branch> <previous PR branch or origin/main>`, `git restore --source=<last task commit> -- .`,
  `git add -A`, `git commit -S`. Check with `git log --format='%h %G?'` before pushing. Five touches in all.
- Every PR targets `main`, says which PR it builds on, says why it is over 400 lines (a new package), and closes its
  batch issues (`Closes #106`, ...). End PR bodies with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- **Allowed** (Scott, 2026-12-28): create and push the five PR branches, open their PRs, create and update the issues.
  **Not allowed:** merge, force-push, tag, publish, run `publish-jetbrains.yml`, create environments or secrets,
  upload to the Marketplace, change any signing setting.
- Do not wait for merges. Fix a failing PR on its own branch with a new signed commit, then merge that branch forward
  (`git merge -S`). No rebasing.
- The repo is public: no email addresses, secrets or graph contents in issues, PRs or commit messages.

## Documents

| File | What |
|---|---|
| [parity.md](parity.md) | Every VS Code feature, where its code is, and the JetBrains form. The definition of done |
| [decisions.md](decisions.md) | D1-D12, operational answers, the JCEF trial's numbers, facts checked in the IDE |
| [protocol.md](protocol.md) | Pages, routes, content policies and messages between Kotlin and the pages |
| [diagrams/component-map.md](diagrams/component-map.md), [diagrams/data-flow.md](diagrams/data-flow.md) | Structure and the three main flows |
| [spike/](spike/) | The trial plugin and its results. The pattern for T10 and T21 |
| [decision-journal.md](decision-journal.md) | Append to it |

`plans/` is tracked in git since 2026-12-28 (Scott), and the repo is public. Commit this folder's changes with the
task they belong to. Nothing private goes in it.

Pattern to copy from: `~/git/knowvah/plantuml-plugins/packages/jetbrains` (read only).

## Environment

- Node: the default is 25, so run `volta run --node 26.3.1 pnpm -r build` (and `-r typecheck`, `-r test`) directly,
  never through a nested `pnpm build`.
- Gradle: in `packages/jetbrains`. Create `local.properties` (gitignored) with
  `platformLocalPath=<home>/Applications/IntelliJ IDEA.app/Contents`, with the home folder written out (build 263, 2026.3). JDK 21 is installed.
- `runIde` and the smoke run open a sandbox IntelliJ window on Scott's screen. Keep runs short, and close what you open.
- Real graphs for T22: `export DOT_EXPLORER_GRAPHS_DIR=~/git/sseely/graphviz-wt/style-tests/share/examples` in each
  shell call. **Never copy `world.gv` contents into the repo, a log, an issue or a PR** (IP addresses, host names).
- `.claude/settings.autonomous.json` was left as it is (see the journal). A Gradle command may ask for permission.

## Quality gates (after every batch, and before each push)

Build first; the rest can then run at the same time.

- command: `volta run --node 26.3.1 pnpm -r build` / pass: exit 0 / on_fail: fix_and_rerun
- command: `volta run --node 26.3.1 pnpm -r typecheck` / pass: exit 0 / on_fail: fix_and_rerun
- command: `volta run --node 26.3.1 pnpm coverage` / pass: exit 0, new files under `packages/jetbrains/src/web` at 90%
  or more, leaving out the `main.ts` files that only connect a page / on_fail: fix_and_rerun
- command: `cd packages/jetbrains && ./gradlew check buildPlugin verifyPluginStructure` / pass: exit 0 / on_fail: fix_and_rerun
- from batch 6: `cd packages/jetbrains && ./gradlew smokeTest` / pass: exit 0 / on_fail: fix_and_rerun
- from T23: `cd packages/jetbrains && ./gradlew verifyPlugin koverVerify` / pass: exit 0 / on_fail: fix_and_rerun
- command: `git diff --name-only <previous batch's last commit>...HEAD` / pass: only the batch's write-sets and
  `plans/dot-jetbrains/` / on_fail: stop

Timing tests in `packages/explorer` fail at high load. Check `uptime` and rerun before calling it a regression.
No linter. The complexity hook applies to TypeScript and Kotlin: 500-line files, 30-line functions, CCN 10, 5 parameters.
Tests first for anything with logic. Kotlin: keep logic in plain functions and classes that tests can call without an
IDE; the classes that touch Swing or JCEF stay thin.

## Stop and ask Scott

1. A file outside the write-sets must change, including any source in `core`, `explorer`, `markdown-it` or `vscode`.
   Never edit dot-engine.
2. A dependency beyond the approved ones is needed (Kotlin, Gradle, IntelliJ Platform Gradle plugin and its test
   framework, JUnit, Kover), or a bundled licence is missing or unexpected.
3. A VS Code feature cannot be built as VS Code has it. Stop; do not drop it.
4. An approved decision (D1-D12, the operational answers) turns out to be wrong.
5. T15: the Markdown fence class is not as inferred, or the obsolete extension point is rejected.
6. The plugin verifier reports a compatibility or internal-API problem that cannot be fixed without losing a feature.
7. A content policy would have to be loosened.
8. The explorer misses a `docs/dot-explorer/design.md` target on a quiet machine. Report the numbers; keep the target.
9. The same check fails after two fixes. State the cause, or what is ruled out.
10. Signing a commit fails. Never change a signing setting.
11. Anything needing the Marketplace account, a secret, a tag, a GitHub environment, or publishing.

## Push forward, and log it

- Wording that VS Code does not fix, colours, icon drawing, toolbar placement, names inside the write-sets, test details.
- Splitting a file or function for the complexity limits.
- Minor and patch versions of approved dependencies.
- Keeping the smoke run local if software WebGL2 cannot run it in CI (D10).
- Waiting for a quiet machine before a timing check. If it stays busy, finish the rest and give Scott the command.

## Result

(Filled in by T27.)
