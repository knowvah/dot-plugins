# T5: Model: graph kind, attribute sites, node names

## Task
Read the tree into what the features ask about: the graph kind, every attribute with its place, every node occurrence, and the rules for names.

## Writes
`packages/language/src/{model.ts,model.test.ts,ids.ts,ids.test.ts,index.ts}`

## Reads
[contracts.md](../contracts.md#places), [contracts.md](../contracts.md#node-names), [decisions.md](../decisions.md#d7-node-identity)

## Interface and notes
- `buildModel(text)` parses and returns `{ text, tree, errors, kind: "graph" | "digraph" | null, strict, sites, nodes, edgeOps }`.
- A site: `{ name, nameStart, nameEnd, value, valueStart, valueEnd, place }`; `value` is the id's text (quotes removed), null for an HTML string or a missing value.
- A node occurrence: `{ name, start, end }`, the range of the id only, never the port. Ids in an edge statement, a node statement and inside subgraphs all count. A subgraph's own name is not a node.
- `edgeOps`: `{ op: "->" | "--", start, end }[]`.
- `ids.ts`: `idText(raw)` and `quoteIfNeeded(name)` as in the contracts. Pure functions; T20 ports them with the same cases.
- Table-driven tests: write the cases as arrays so T20 can copy them.

## Acceptance criteria (write these tests first)
- Given `digraph { a -> "a" -> A }`, when the model is built, then the nodes named `a` have two occurrences and `A` has one.
- Given `graph { subgraph cluster_x { color=red } subgraph s { rank=same } node [shape=box] a -- b [dir=both] }`, then the four sites have the places `cluster`, `subgraph`, `node` and `edge`.
- Given `digraph { a:n -> b:s:w }`, then the node ranges cover `a` and `b` only.
- Given `quoteIfNeeded`, then `ab` stays `ab`, `ab cd` becomes `"ab cd"`, `node` becomes `"node"`, `1.5` stays `1.5`, and `a"b` becomes `"a\"b"`.
- Given a text with a syntax error, when the model is built, then it still returns the sites and nodes of the statements that parsed.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T5): ...`. Tick T5 in #134.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
