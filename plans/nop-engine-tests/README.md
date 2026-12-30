# Mission: nop-engine-tests, `engine=nop2` tested in every plugin

**Before anything else, read `~/.claude/docs/reference/autonomous-execution.md` in full.** Read it, this file and
[decision-journal.md](decision-journal.md) again after every compaction. The queue's own rules win over this brief.

## Objective

Finish issue #94. Pull request #102 (merged 2026-12-28, released) already did most of it: the engine lists, the
`// engine: nop2` comment, the "no position" error, the READMEs and dot-engine 2.21.3. Two items were left open:

1. "Test one diagram with `engine=nop2` in build and client mode", for every package. Only `packages/core` has it.
2. Check the listed attributes again on the new release. Done while planning: see [decisions.md](decisions.md#attributes-checked).

So this mission adds **tests only**. All of them are expected to pass at once: planning ran the built plugins with
`nop2`, and the build output kept the edge route in the four that draw at build time.

**Done when:** a positioned graph with `engine=nop2` is shown by a test to keep its edge route in markdown-it,
VitePress, Eleventy, Docusaurus, React, `<dot-diagram>`, and the VS Code and JetBrains previews.

**Out of scope:** any change to shipped code, READMEs or `package.json`; the `nop` and `yInvert` render options; a newer
dot-engine; the documentation site's pages (#115 to #124).

## Branch

Work on `chore/issue-queue`, already checked out, from the base sha the executor is given. Create no other branch and
never merge main into it. Commit per task. At the end tag the tip `nop-engine-tests/pre-squash`, then
`git reset --soft <base>` and make **one** commit, with this folder in it:
`test: cover the nop2 engine in every plugin`, footer `Refs: #94` (not `Closes`).
Its type must stay `test`: nothing here may cause a release.

## Status

All tasks inline, one after another.

| Batch | Tasks | Done |
|---|---|---|
| [1 Tests](batch-1/overview.md) | T1, T2, T3 | [x] |

## GitHub issues

| Issue | Type | Title | Parent | Blocked by | Tasks |
|---|---|---|---|---|---|
| #94 | (as filed) | Support the nop engines and other features coming in dot-engine | none | none (dot-engine#399 and #220 are closed, released in 2.20.0) | T1 to T3 |

Progress comments: driver. #94 has no sub-issues.

## Quality gates

After the batch. `P` stands for `volta run --node 26.3.1 pnpm`.

| Command | Pass | On fail |
|---|---|---|
| `P -r build` | exit 0 | fix_and_rerun |
| `P -r typecheck` | exit 0 | fix_and_rerun |
| `P coverage` | exit 0 | fix_and_rerun |
| `lizard <each changed or new test file> -C 10 -T nloc=30 -a 5 -w` | no warnings | fix_and_rerun |
| in `packages/jetbrains`: `JAVA_TOOL_OPTIONS=-Djava.awt.headless=true ./gradlew check buildPlugin verifyPluginStructure verifyPlugin koverVerify` | exit 0 | fix_and_rerun |
| `git diff --name-only <base>` | only the write-sets and this folder | stop |

- lizard runs on files, not folders: the source folders of `core`, `vscode` and `jetbrains` have five warnings in
  files this mission does not touch (listed in the journal). Do not fix them here.
- Timing tests in `packages/explorer` and `packages/language/src/speed.test.ts` fail under load. When only those fail,
  check `uptime` and rerun later. Never raise a limit.

## Stop conditions

1. A new test shows a defect in shipped code. Diagnose it to a stated mechanism, record it, and stop: a fix would
   change this mission's commit type and cause a release.
2. A file outside the write-sets needs a change.
3. The same gate fails after two fixes, or the same place was changed three times for one failing check.
4. A decision in [decisions.md](decisions.md) turns out to be wrong.

## Push forward

- Names and wording of tests, and where in a file they go.
- Waiting for the asynchronous render in another way than the task suggests.

## Documents

- [decisions.md](decisions.md): the decisions, the options turned down, the attribute check
- [diagrams/component-map.md](diagrams/component-map.md), [diagrams/data-flow.md](diagrams/data-flow.md)
- [decision-journal.md](decision-journal.md)

## Summary at the end

- Tasks: 3 of 3 done. Tests only; no shipped file changed, and no defect was found.
- Decisions while executing: one, on how three tests compare the graph (see the journal). Nothing to review.
- Gates: all green, after one lizard warning was diagnosed and removed.
- Review: ten findings fixed, none refuted (see the journal).
- Follow-ups: #152, a defect in shipped code that was there before.
