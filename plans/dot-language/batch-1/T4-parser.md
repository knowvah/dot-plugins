# T4: Tolerant parser, checked against dot-engine

## Task
Parse tokens into a tree that holds every token, report syntax errors with ranges, and keep going after each one.

## Writes
`packages/language/src/{tree.ts,parser.ts,parser.test.ts,engine-agreement.test.ts,index.ts}`, `packages/language/fixtures/syntax/*`, `packages/language/package.json`, `pnpm-lock.yaml`

## Reads
[decisions.md](../decisions.md#d1-two-implementations-no-language-server), [contracts.md](../contracts.md#fixtures), `https://graphviz.org/doc/info/lang.html`, `packages/jetbrains/src/test/resources/fixtures/{small.dot,engine.dot,positioned.gv,broken.dot}`

## Interface and notes
- Recursive descent, one function per grammar rule, so T17 can mirror it rule for rule: graph, statement list, statement (node, edge, attribute, assignment, subgraph), attribute list, attribute, node id with port, id (with `+` concatenation).
- Tree nodes: `{ kind, start, end, children }`; a leaf is a token. Comments and white space stay in the tree. The text of the tree equals the input.
- Recovery: on an unexpected token inside a statement, mark an error node and skip to the next `;`, `}`, `]` or a token that can start a statement. An unclosed `{` or `[` is one error at the end. Never loop without consuming.
- Add `@knowvah/dot-engine` as a dev dependency, at the version the workspace already has. `engine-agreement.test.ts` calls its `parse`: for every text where this parser reports an error, the engine must throw. Run it over the syntax fixtures and over each valid fixture with one token deleted, at every position.
- The other direction is covered by the valid cases: `small.dot`, `engine.dot`, `positioned.gv` and every valid fixture give no error. `broken.dot` gives one.
- Write at least 15 cases under `fixtures/syntax`: valid graphs of each form, and one error of each kind. Stop condition 4 applies.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/syntax`, when parsed, then the start of the first error equals `firstError`, or there is no error when it is null.
- Given `digraph { a -> ; b -> c }`, when parsed, then one error is reported and the tree still holds an edge statement for `b -> c`.
- Given any fixture text, valid or not, when parsed, then joining the leaf tokens gives the text back, and nothing throws.
- Given `small.dot`, `engine.dot` and `positioned.gv`, when parsed, then no error; given `broken.dot`, then at least one.
- Given every text in the agreement set where the parser reports an error, when `@knowvah/dot-engine` parses it, then it throws.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T4): ...`. Tick T4 in #134.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
