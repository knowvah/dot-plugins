# Mission: docs-first-pages, "Choose a plugin" and "Getting started"

**Before anything else, read `~/.claude/docs/reference/autonomous-execution.md` in full.** Read it, this file and
[decision-journal.md](decision-journal.md) again after every compaction. The queue's own rules win over this brief.

## Objective

The first two real pages of the documentation site (`docs-site/`), in English.

- **Choose a plugin** answers "I use X, what do I install?", explains drawing at build time against drawing in the
  browser, and says when dot-explorer or the dot-engine library is the better choice.
- **Getting started** goes from an empty folder to a drawn graph with the VitePress plugin, then explains once what all
  plugins share: the engine version, options in the fence, colours in dark mode, errors, very large graphs.

**Done when** (issue #115): every published package is reachable from "Choose a plugin"; what the plugins share is
explained once, at addresses that the plugin pages can link to.

**Out of scope:** the pages of the single plugins (#116 to #124) and shortening their READMEs; the JetBrains plugin
([D3](decisions.md#d3-the-jetbrains-plugin-is-left-out)); translations (#125); any change below `packages/`;
the open defects #147, #149, #152 and #153. The pages describe how things are today.

## Branch

Work on `chore/issue-queue`, already checked out, from the base sha the executor is given. Create no other branch and
never merge main into it. Commit per task. At the end tag the tip `docs-first-pages/pre-squash`, then
`git reset --soft <base>` and make **one** commit, with this folder in it:
`docs(site): add choose a plugin and getting started`, footer `Refs: #115` (not `Closes`).
Its type must stay `docs`: nothing here may cause a release.

## Status

All tasks inline, one after another: T1 and T2 change the same files.

| Batch | Tasks | Done |
|---|---|---|
| [1 Pages](batch-1/overview.md) | T1, T2, T3 | [x] |

## GitHub issues

| Issue | Type | Title | Parent | Blocked by | Tasks |
|---|---|---|---|---|---|
| #115 | Task | Write "choose a plugin" and getting started | #113 | #114 (`queue:on-branch`) | T1 to T3 |

Progress comments: driver. #115 has no sub-issues.

## Quality gates

After the batch. `P` stands for `volta run --node 26.3.1 pnpm`.

| Command | Pass | On fail |
|---|---|---|
| `P -r build` | exit 0 | fix_and_rerun |
| `P -r typecheck` | exit 0 | fix_and_rerun |
| `P coverage` | exit 0, new source files at 90% or more | fix_and_rerun |
| `lizard docs-site -C 10 -T nloc=30 -a 5 -w -x "*/node_modules/*" -x "*/dist/*" -x "*/cache/*"` | no warnings | fix_and_rerun |
| `P --filter dot-plugins-docs docs:build` | exit 0, no dead links | fix_and_rerun |
| `git diff --name-only <base>` | only the write-sets and this folder | stop |

- During a task, `P --filter dot-plugins-docs test` and `typecheck` are enough.
- The Gradle gate does not apply: nothing that the JetBrains plugin bundles changes.
- Timing tests in `packages/explorer` and `packages/language/src/speed.test.ts` fail under load. When only those fail,
  check `uptime` and rerun later. Never raise a limit.

## Stop conditions

1. A file outside the write-sets needs a change, above all below `packages/`.
2. The steps on a page do not work with the packages that are on npm, and other words on the page cannot correct that.
3. The same gate fails after two fixes, or the same place was changed three times for one failing check.
4. A decision in [decisions.md](decisions.md) turns out to be wrong.

## Push forward

- Wording, order within a page, the buttons on the start page, names and shape of tests.
- A fact in this brief that the code contradicts: follow the code, and log it.
- A new defect in a package: search, then file it as the queue's rules say; the page describes what happens today.

## Documents

- [decisions.md](decisions.md): the decisions, and the [facts](decisions.md#facts-checked-while-planning) checked
- [diagrams/component-map.md](diagrams/component-map.md), [diagrams/data-flow.md](diagrams/data-flow.md)
- [decision-journal.md](decision-journal.md)

## Summary

- **Tasks:** 3 of 3 done, 2026-12-30.
- **Decisions:** all seven of the brief were kept. The journal has those taken on the way.
- **Gates:** all pass; the journal has the results.
- **Found and filed:** #154 (size of dot-explorer), #155 (path of Node in the panel after a timeout), and a comment on
  #147 (`fontcolor=black`). The pages describe what happens today, and `.vitepress/README.md` lists the sentences to
  change when each is fixed.
- **Next:** #116 to #124 replace their links in "Choose a plugin" and link to the shared sections. #124 adds JetBrains.
