# T25: Folding and structure view

## Task
Folding regions and the structure view, with the same structure as VS Code's folds and outline.

## Writes
`K/structure/{DotFoldingBuilder.kt,DotStructureViewFactory.kt,DotStructureElement.kt,DotOutline.kt}`, tests, `plugin.xml`

## Reads
`packages/language/src/{outline.ts,folding.ts}` and their tests, `https://plugins.jetbrains.com/docs/intellij/folding-builder.html`, `https://plugins.jetbrains.com/docs/intellij/structure-view.html`

## Interface and notes
- `DotOutline.kt`: the outline and fold rules as plain functions over the model, mirroring the TypeScript.
- Folding: placeholder `{...}`, `[...]` and `/*...*/`; nothing folded by default.
- Structure view: graph, cluster, subgraph and node elements with platform icons; selecting one moves the cursor to `start`.
- Register with `<lang.foldingBuilder language="DOT">` and `<lang.psiStructureViewFactory language="DOT">`.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/structure`, then the fold regions, as line pairs, equal `folds`.
- Given each case in `fixtures/structure`, then the structure view's tree, as kind, name, start and children, equals `outline`.
- Given a one-line block, then no fold region.
- Given a file with a syntax error in the middle, then the structure view still lists what parsed.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T25): ...`. Tick T25 in #139.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
