# T27: Hand-over

## Task
Check the whole mission against parity.md, and write what Scott needs to do next.

## Writes
`plans/dot-jetbrains/README.md` ("Result"), `plans/dot-jetbrains/decision-journal.md`

## Reads
[parity.md](../parity.md), [decision-journal.md](../decision-journal.md), every batch overview

## Interface and notes
- Go through parity.md row by row and write, per row, where it was checked (a test name, a smoke check, or "by hand"
  with the journal entry). A row with no check is not done: go back to its task.
- Run every gate once more, and the smoke run with `DOT_EXPLORER_GRAPHS_DIR` set if the machine is quiet.
- "Result" in the README, for Scott: the path of the zip and how to install it from disk; what to try by hand (a short
  list); the signing key steps; the four secrets and the `jetbrains-marketplace` environment; the first upload by hand
  at the vendor page; then the workflow. Also: open PRs and their order, anything a stop condition left open, known
  differences from VS Code.
- Comment a short form of it on #105 (no email addresses, no secrets, no paths under the home folder).
- Update the auto-memory note `dot-jetbrains-plugin` with the state, if the session has that memory.

## Acceptance criteria (write these tests first)
- Given all gates and the smoke run pass, when the mission ends, then the README's "Result" lists the zip, the install
  steps, the key steps, the four secrets, the first upload and the hand checks.
- Given parity.md, when the result is read, then every row names its check.
- Given #105, when read, then it has the hand-over comment and each batch issue has its boxes ticked.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T27): ...`.

**Observability:** N/A.
**Rollback:** Reversible. Revert the commit.
