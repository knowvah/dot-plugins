# T6: The six checks, their fixes, and the speed test

## Task
Report the problems in a model, with levels, exact ranges, shared messages and quick-fix edits; and prove the whole path is fast enough to run while typing.

## Writes
`packages/language/src/{diagnostics.ts,diagnostics.test.ts,distance.ts,distance.test.ts,speed.test.ts,index.ts}`, `packages/language/fixtures/diagnostics/*`, `packages/language/data/messages.json`

## Reads
[decisions.md](../decisions.md#d6-levels-and-switches), [contracts.md](../contracts.md#rules-both-editors-follow), `https://dot-engine.knowvah.com/docs/colors` (every colour form; fetch it)

## Interface and notes
- `diagnose(model, options)` returns syntax errors (code `syntax`, level error, the parser's range and message) followed by the five checks, sorted by start. `options`: `{ unknownAttributes: boolean }`, default true.
- A fix is data: `{ title, start, end, text }`. Edge operator: replace the operator. Unknown attribute: replace the name with the nearest known one (`distance.ts`, rule in the contracts).
- Ranges: the operator; the attribute name for `unknown-attribute` and `misplaced-attribute`; the value (with its quotes) for `invalid-value` and `invalid-color`.
- Settle the message wording here, once, in `messages.json`. For `misplaced-attribute`, `{1}` is "a graph", "a cluster", "a subgraph", "a node" or "an edge", and `{2}` the `appliesTo` list.
- Write at least 25 cases under `fixtures/diagnostics`: each check firing, each check not firing on a near miss (`center=yes`, `shape=BOX`, a colour of each documented form, `colorscheme` set, a value starting with `/`), a fix for each fixable code, one case with `unknownAttributes: false`.
- `speed.test.ts`: generate a 500,000-byte digraph (nodes with attributes, edges, clusters), run `buildModel` and `diagnose` three times and take the best. Assert a bound of 500 ms; journal the measured number. Target 150 ms on a quiet machine (stop condition 10).

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/diagnostics`, when diagnosed with its options, then code, level, start, end, message and fix of every problem equal the expected list.
- Given `digraph { a -- b }`, then one `edge-operator` error on the range of `--`, with a fix whose text is `->`; given `graph { a -> b }`, then the fix text is `--`.
- Given `digraph { a [colour=red] }`, then one `unknown-attribute` hint with the fix `color`; given the option `unknownAttributes: false`, then no problem.
- Given `digraph { center=yes; a [shape=BOX, color="#ff000080"] }`, then no problem; given `a [rankdir=LR]`, then one `misplaced-attribute` hint on `rankdir`.
- Given the generated 500,000-byte graph, when parsed and diagnosed, then the best of three runs is under 500 ms, and the journal has the number.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T6): ...`. Tick T6 in #135.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
