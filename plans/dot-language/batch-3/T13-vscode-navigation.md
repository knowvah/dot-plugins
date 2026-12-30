# T13: Outline, folding, go to, usages, rename

## Task
Document symbols, folding ranges, definition, references and rename in VS Code.

## Writes
`packages/vscode/src/language/{symbols.ts,symbols.test.ts,folding.ts,folding.test.ts,navigation.ts,navigation.test.ts,register.ts}`, `packages/vscode/test/helpers/fake-vscode.ts`

## Reads
[decisions.md](../decisions.md#d7-node-identity), `https://code.visualstudio.com/api/language-extensions/programmatic-language-features`

## Interface and notes
- Symbols: graph → Module, cluster and subgraph → Namespace, node → Variable; hierarchical `DocumentSymbol`s.
- Folding ranges from `folds`. The language configuration's bracket folding stays; ranges from a provider take over.
- Definition: the first occurrence. References: all occurrences. Rename: `prepareRename` returns the id's range, or rejects with a message when the cursor is not on a node; `provideRenameEdits` edits that file only.
- Document highlights (the other uses of the node under the cursor) come free from `occurrencesAt`: register them.

## Acceptance criteria (write these tests first)
- Given `digraph G { subgraph cluster_a { x } z }`, when symbols are asked, then `G` (Module) with children `cluster_a` (Namespace, child `x`) and `z`.
- Given a rename of node `a` to `my node`, then a workspace edit for that document only, replacing each occurrence with `"my node"`.
- Given go to definition on the second use of `a`, then the range of the first; given find references, then every occurrence.
- Given prepare-rename on a keyword, then it rejects with a message; given a multi-line block, then one folding range for it.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T13): ...`. Tick T13 in #136.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
