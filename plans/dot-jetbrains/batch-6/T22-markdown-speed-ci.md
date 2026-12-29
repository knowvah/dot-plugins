# T22: Markdown and speed checks, CI trial

## Task
Add the Markdown preview and the two real graphs to the smoke run, and try the smoke run in CI.

## Writes
`packages/jetbrains/smoke/**`, `.github/workflows/ci.yml`

## Reads
`docs/dot-explorer/design.md` ("Targets", line 25 on), [decisions.md](../decisions.md) "Operational answers" (targets)
and "The JCEF trial", [spike/js/main.ts](../spike/js/main.ts) (how first view and fps were measured)

## Interface and notes
- Markdown: a fixture `doc.md` with one `dot` fence; open its preview; pass when a `.dot-diagram svg` exists in the
  preview's page (ask the page through the Markdown panel, or through the bridge posting a count; choose what needs no
  change outside `smoke/`, and journal it).
- Speed: only when `DOT_EXPLORER_GRAPHS_DIR` is set. Open `4elt.gv` and `world.gv` from it in the explorer; measure
  the time from `open` to ready and the frame rate while panning, as the trial did. Targets: `4elt.gv` first view
  within 2 s at 60 fps; `world.gv` within 8 s at 30 fps or more. A miss fails the run. Without the variable, print
  that the speed checks were skipped.
- **Never copy either graph, or any line of `world.gv`, into the repo, the result file, a log, an issue or a PR.**
  Results hold numbers only.
- Check `uptime` first; a busy machine makes these numbers worthless (README, push-forward list).
- CI trial: a `jetbrains-smoke` job running `xvfb-run ./gradlew smokeTest` on `ubuntu-latest`, without the speed
  checks. Push the PR branch only when Scott has signed (batch 7's PR); to try earlier without a push, run it locally
  with software rendering if you can force it. If software WebGL2 cannot run the explorer checks in CI, remove the
  job, and say in the journal and in `packages/jetbrains/README.md` (T24) that the smoke run is a local release check.
  Do not leave a failing or skipped job behind.

## Acceptance criteria (write these tests first)
- Given the Markdown fixture, when the smoke run opens its preview, then a `.dot-diagram svg` exists.
- Given `DOT_EXPLORER_GRAPHS_DIR`, when the smoke run opens `4elt.gv` and `world.gv`, then first view and frame rate
  meet the targets, else the run fails with the numbers.
- Given the variable is not set, when the smoke run runs, then the speed checks are reported as skipped and the run
  can still pass.
- Given CI, when the `jetbrains-smoke` job runs under xvfb, then it passes; or the job is removed and the journal says
  why.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T22): ...`.

**Observability:** Numbers only: milliseconds, frames per second, node and edge counts.
**Rollback:** Reversible. Revert the commit.
