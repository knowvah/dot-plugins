# T7: Completion

## Task
Say what can be typed at a cursor.

## Writes
`packages/language/src/{completion.ts,completion.test.ts,index.ts}`, `packages/language/fixtures/completion/*`

## Reads
[contracts.md](../contracts.md#typescript-surface-of-knowvahdot-language-suggested-names), [contracts.md](../contracts.md#places)

## Interface and notes
- `completionsAt(text, offset)` returns `{ label, kind }[]`; the editors filter by the typed prefix themselves, so return the whole set for the place.
- Decide the place from the tokens before the cursor, not from a finished tree: the text is usually broken while typing.

| Cursor | Suggestions |
|---|---|
| Start of a statement | keywords that fit (`node`, `edge`, `graph`, `subgraph`), node names in the file |
| Start of the file | `strict`, `graph`, `digraph` |
| Inside `[ ]`, at a name | attributes whose `appliesTo` fits the place |
| After `name=` in a list or a body | the attribute's `values`; shapes for `shape`; arrow names for type `arrowType`; style names for `style`; x11 colour names for types `color` and `colorList`; engines for `layout` |
| After `->` or `--` | node names in the file |
| After `node:` | compass points |
| In a comment, in a quoted string that is not a value, in an HTML string | nothing |

- Body-level `name=` (graph attributes) uses the place of the enclosing graph, cluster or subgraph.
- Write at least 12 cases under `fixtures/completion`, one per row and place.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/completion`, when asked at its `<caret>`, then the set of labels equals `labels`.
- Given `digraph { a [shape=<caret>] }`, then the 63 shape names, kind `value`.
- Given `digraph { a -> b [<caret>] }`, then every label is an attribute whose `appliesTo` has `edge`, and `rankdir` is not among them.
- Given `digraph { alpha; beta; alpha -> <caret> }`, then `alpha` and `beta`, kind `node`; given `a:<caret>`, then the ten compass points.
- Given a cursor inside `// ...` or inside `<b>...</b>`, then an empty list.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T7): ...`. Tick T7 in #135.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
