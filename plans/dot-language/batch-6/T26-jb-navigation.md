# T26: Go to, find usages, rename for nodes

## Task
References between the uses of a node, so that go to declaration, find usages, highlight usages and rename work.

## Writes
`K/navigation/{DotNodeReference.kt,DotFindUsagesProvider.kt,DotRefactoringSupport.kt,DotNamesValidator.kt,DotIdManipulator.kt,DotElementFactory.kt}`, `K/psi/DotNodeId.kt` (and the id class it needs), tests, `plugin.xml`

## Reads
`packages/language/src/nodes.ts` and its tests, [decisions.md](../decisions.md#d7-node-identity), `https://plugins.jetbrains.com/docs/intellij/references-and-resolve.html`, `https://plugins.jetbrains.com/docs/intellij/find-usages.html`, `https://plugins.jetbrains.com/docs/intellij/rename-refactoring.html`

## Interface and notes
- The node id is a `PsiNameIdentifierOwner`; its name is `idText`. The first occurrence in the file is the declaration; every occurrence has a reference that resolves to it.
- `setName` writes `quoteIfNeeded(newName)` through `DotElementFactory` (a file made from text, the id taken from it).
- The names validator accepts any non-empty name (quoting makes it valid) and reports the six keywords as keywords.
- Scope: the file. No stub index.
- Ports, subgraph names, attribute names and HTML-like ids have no reference.
- Register: `<lang.findUsagesProvider>`, `<lang.refactoringSupport>`, `<lang.namesValidator>`, `<lang.elementManipulator>`, each for `DOT`.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/nodes`, when usages are searched at `<caret>`, then the ranges (declaration included) equal `occurrences`, or nothing is found when `name` is null.
- Given each case with `renameTo`, when the rename refactoring runs, then the file's text equals `<case>.after.gv`.
- Given go to declaration on the second use of `a`, then the cursor is at the first.
- Given a rename of `a` to `my node` in `digraph { a -> "a" }`, then `digraph { "my node" -> "my node" }`.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T26): ...`. Tick T26 in #139.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
