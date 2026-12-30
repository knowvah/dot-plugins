# T8: Outline and folds

## Task
Give the structure of a file: what an outline shows, and which line ranges fold.

## Writes
`packages/language/src/{outline.ts,outline.test.ts,folding.ts,folding.test.ts,index.ts}`, `packages/language/fixtures/structure/*`

## Reads
[contracts.md](../contracts.md#fixtures) (the `structure` row), [decisions.md](../decisions.md#d8-what-parity-means)

## Interface and notes
- Outline kinds: `graph` (the root; name is its id or the keyword), `cluster`, `subgraph` (name is its id, or `subgraph` when it has none), `node` (a node's first occurrence only, placed under the block where it first appears). Edges are not in the outline.
- `start` is the offset of the name (or of the keyword when there is no name).
- Folds: a `{ }` block, a `[ ]` list and a block comment, when they span more than one line; from the line of the opener to the line of the closer.
- Write at least 6 cases under `fixtures/structure`, one with a syntax error in the middle.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/structure`, then outline and folds equal the expected values.
- Given `digraph G { subgraph cluster_a { x } subgraph cluster_b { y } z }`, then the outline is `G` with children `cluster_a` (child `x`), `cluster_b` (child `y`) and `z`.
- Given a node that appears three times, then the outline lists it once, at its first occurrence.
- Given a block, an attribute list and a block comment that each span lines 2 to 5, then three folds `[2, 5]`; given a one-line block, then none.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T8): ...`. Tick T8 in #135.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
