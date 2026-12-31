# Mission: docs-site, the documentation site and its deployment

**Before anything else, read `~/.claude/docs/reference/autonomous-execution.md` in full.** Read it, this file and
[decision-journal.md](decision-journal.md) again after every compaction. The queue's own rules win over this brief.

## Objective

A VitePress site in `docs-site/`, a private workspace package that is never published, ready to be served at the root
of `dot-plugins.knowvah.com`. It has the Knowvah theme, draws its diagrams with this workspace's own
`@knowvah/vitepress-plugin-dot`, has live samples like dot-engine's site, and has the language setup that the
translations (#125) will fill. A workflow builds it on pull requests and deploys it from `main`.

**Done when** (issue #114): `pnpm -r build` and the existing CI still pass and release-please ignores the package; the
site builds in CI and the workflow deploys it; a home page and one sample page render, in light and dark mode.

**Out of scope:** the content pages (#115 to #124); any translation, also of VitePress's own texts (#125); changes to
dot-engine or to a published package; dot-engine's playground, gallery, keyword catalogue, reports and `pending`
pages; a check for broken anchors; Pages settings, DNS, and running a workflow.

## Branch

Work on `chore/issue-queue`, already checked out, from the base sha the executor is given. Create no other branch and
never merge main into it. Commit per task. At the end tag the tip `docs-site/pre-squash`, then
`git reset --soft <base>` and make **one** commit:
`docs(site): add the vitepress documentation site and its deployment`, footer `Refs: #114` (not `Closes`).
Its type must stay `docs`: nothing here may cause a release.

## Status

All tasks inline and in order; each builds on the one before. Nothing runs in parallel.

| Batch | Tasks | Done |
|---|---|---|
| [1 Package and theme](batch-1/overview.md) | T1, T2 | [x] |
| [2 Languages](batch-2/overview.md) | T3, T4, T5, T6 | [x] |
| [3 Live samples](batch-3/overview.md) | T7, T8 | [x] |
| [4 Site and deployment](batch-4/overview.md) | T9, T10, T11 | [x] |

## GitHub issues

| Issue | Type | Title | Parent | Blocked by | Tasks |
|---|---|---|---|---|---|
| #113 | Epic | A documentation site for the plugins | none | none | none |
| #114 | Task | Set up a VitePress documentation site and its deployment | #113 | none | T1 to T11 |

Progress comments: driver. #114 has no sub-issues.

## Quality gates

After every batch. `P` stands for `volta run --node 26.3.1 pnpm`. Run `P install --frozen-lockfile` first whenever a
`package.json` or the lockfile changed.

| Command | Pass | On fail |
|---|---|---|
| `P -r build` | exit 0 | fix_and_rerun |
| `P -r typecheck` | exit 0 | fix_and_rerun |
| `P coverage` | exit 0, and each new file at 90% or more for lines, branches and functions | fix_and_rerun |
| `lizard docs-site -C 10 -T nloc=30 -a 5 -w -x "*/node_modules/*" -x "*/dist/*" -x "*/cache/*"` | no warnings | fix_and_rerun |
| `P --filter dot-plugins-docs docs:build` (from batch 4) | exit 0, no dead links | fix_and_rerun |
| `git diff --name-only <batch start>` | only the write-sets of the batch and this folder | stop |

The Gradle gate does not apply: no package that the JetBrains plugin bundles changes.
`packages/explorer` and `packages/language/src/speed.test.ts` have timing tests that fail under load. When only those
fail, check `uptime` and rerun later. Never raise a limit.

## Stop conditions

1. A file outside the write-sets needs a change, above all in a published package or in dot-engine.
2. The same gate fails after two fixes, or the same place was changed three times for one failing check.
3. A decision in [decisions.md](decisions.md) turns out to be wrong.
4. The lockfile changes more than T1 allows, or a package that is not in the lockfile today, other than
   `@knowvah/theme`, seems to be needed.
5. A token would have to be printed, copied or written to a file in the repository.

## Push forward

- Wording of the two pages, class names, file names inside the write-set, and the shape of tests.
- Small differences from dot-engine's files that this repository's linters, Node or TypeScript need. Log them.
- A VitePress type that TypeScript 7 rejects: leave `config.ts` out of `tsc`, as dot-engine does, and log it.
- VitePress warnings that do not fail the build and are not about links.

## Documents

- [decisions.md](decisions.md): the decisions, with the options that were turned down
- [diagrams/component-map.md](diagrams/component-map.md), [diagrams/data-flow.md](diagrams/data-flow.md)
- [decision-journal.md](decision-journal.md)

## For the maintainer

Nothing below can be done from the mission. The details are in
[docs-site/.vitepress/README.md](../../docs-site/.vitepress/README.md#deployment). The first three come before the
pull request is merged.

1. Decide about forks: when this repository may read `@knowvah/theme`, a pull request from a fork may be able to read
   it too. "Require approval for all external contributors" (Settings, Actions, General) lets you see each one first.
2. Give this repository read access to the package `@knowvah/theme`: the package's settings, "Manage Actions access".
   Without it the Docs workflow fails and says so; every other workflow still passes.
3. Settings, Pages: set the source to "GitHub Actions". Without it the first deployment from `main` fails.
4. The domain, in this order, so that nobody else can take it: verify it for the organisation, set
   `dot-plugins.knowvah.com` in the Pages settings, create the DNS record, enforce HTTPS. Until then the site is served
   below a folder and looks unstyled, because it is built for the root, and the job `check` fails.

## Summary

- **Tasks:** 11 of 11 done, in four batches, and then reviewed.
- **Gates on the finished branch:** build, typecheck, coverage (154 files, 2,833 tests; every new file at 90% or
  more), lizard and `docs:build` pass. The Gradle gate does not apply: no file of a package changed.
- **Not run:** the Docs workflow, which has never run anywhere, and `actionlint`, which is not installed here.
- **Decisions:** D1 to D9 held; the review corrected a reason in D2. The journal has the smaller ones. One to look at:
  `docs.yml` has no package cache, because forks could read the private theme from it.
- **Follow-ups filed:** #147 (`useCurrentColor` in dark mode), #148 (the type of `withDot`), #149 (drawings are not
  centred), #150 (parse errors in the output of `pnpm coverage`). The site corrects or avoids the first three itself.
