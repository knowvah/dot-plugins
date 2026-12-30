# T23: Completion

## Task
The same suggestions as VS Code, through a completion contributor.

## Writes
`K/completion/{DotCompletionContributor.kt,DotCompletions.kt}`, tests, `plugin.xml`

## Reads
`packages/language/src/completion.ts` and its tests, `https://plugins.jetbrains.com/docs/intellij/code-completion.html`, `https://plugins.jetbrains.com/docs/intellij/completion-contributor.html`

## Interface and notes
- `DotCompletions.kt`: the place logic as a plain function over the tokens before the cursor, mirroring `completion.ts`, returning labels and kinds.
- The contributor is thin: it asks that function and adds `LookupElement`s, with a type text per kind (and a colour icon for colour names if that is cheap).
- The platform inserts a dummy identifier at the cursor before completion: decide the place from the original text and offset, not from the copy.
- Register with `<completion.contributor language="DOT">`.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/completion`, when basic completion runs at `<caret>`, then the set of lookup strings equals `labels`.
- Given a cursor after `shape=` with `bo` typed, then the lookup holds `box` and `box3d` and no attribute name.
- Given a cursor inside a comment or an HTML string, then no DOT suggestion.
- Given `DotCompletions` called with the text and offset of each fixture, with no IDE, then the same label sets.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T23): ...`. Tick T23 in #138.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
