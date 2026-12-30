# T9: Node occurrences and rename

## Task
Find every use of the node under the cursor, and the edits that rename it.

## Writes
`packages/language/src/{nodes.ts,nodes.test.ts,index.ts}`, `packages/language/fixtures/nodes/*`

## Reads
[decisions.md](../decisions.md#d7-node-identity), [contracts.md](../contracts.md#node-names)

## Interface and notes
- `occurrencesAt(model, offset)` returns `{ name, ranges }` when the offset is inside a node id (start inclusive, end inclusive, so a cursor just after the name counts), else null.
- `renameEdits(model, offset, newName)` returns one edit per occurrence, each writing `quoteIfNeeded(newName)`. An empty new name returns an error value, not edits.
- The first range is the "definition" for go-to: the first occurrence in the file.
- Not a node: a port, a compass point, a keyword, an attribute name or value, a subgraph name, an HTML-like id.
- Write at least 8 cases under `fixtures/nodes`, with `<case>.after.gv` for the rename ones.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/nodes`, then name and occurrences equal the expected values, and applying the rename edits gives the text of `<case>.after.gv`.
- Given `digraph { a -> "a"; a [shape=box] }` and a rename of `a` to `my node`, then all three occurrences become `"my node"`.
- Given a cursor on a port (`a:p<caret>ort`), on a keyword, or on an attribute name, then null.
- Given a node whose id is an HTML string, then null: it is left alone.
- Given an empty new name, then an error value and no edits.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T9): ...`. Tick T9 in #135.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
