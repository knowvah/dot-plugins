# T26: Docs

## Task
Bring the repo's docs in line: the package list, the explorer's roadmap, and the JCEF numbers in its design.

## Writes
root `README.md`, `docs/dot-explorer/{README.md,roadmap.md,design.md}`

## Reads
the four files, [decisions.md](../decisions.md) "The JCEF trial" and "Facts checked" (Marketplace), `git log -3 --
docs/dot-explorer` (the last docs change shows the style)

## Interface and notes
- Root README: a `dot-jetbrains` row in the package table, like the `dot-vscode` row, with the Marketplace link form
  `https://plugins.jetbrains.com/plugin/<id>` left as "after the first upload" (the number is not known yet).
- Roadmap: JetBrains moves from "later" to done, with what was built; correct the line saying no JetBrains DOT plugin
  exists (others do: decisions.md lists them).
- design.md: a short JCEF section with the trial's table and what follows from it (off-screen rendering, half the
  stack in a worker, the heap limit, the crash as the out-of-memory signal).
- Follow each file's existing headings and tone. Nothing here is about the mission itself.

## Acceptance criteria (write these tests first)
- Given the roadmap, when read, then JetBrains is done and the "no JetBrains DOT plugin exists" claim is gone.
- Given design.md, when read, then it has a JCEF section with the trial's numbers.
- Given the root README, when read, then the package table has a `dot-jetbrains` row.
- Given every relative link added, when checked, then it resolves.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T26): ...`.

**Observability:** N/A: docs only.
**Rollback:** Reversible. Revert the commit.
