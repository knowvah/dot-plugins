# T12: Completion and hover

## Task
Completion items and hover text in VS Code.

## Writes
`packages/vscode/src/language/{completion.ts,completion.test.ts,hover.ts,hover.test.ts,register.ts}`, `packages/vscode/test/helpers/fake-vscode.ts`

## Reads
[contracts.md](../contracts.md#typescript-surface-of-knowvahdot-language-suggested-names), `https://code.visualstudio.com/api/language-extensions/programmatic-language-features`

## Interface and notes
- Completion kinds: keyword → Keyword, attribute → Property, value → EnumMember (Color for colour names), node → Variable, compass → Constant. Trigger characters `=`, `[`, `,`, `:`, `>`, `-`.
- Hover: markdown built by a pure function from the facts: the name as a heading in code style, then lines "Applies to", "Values" or "Type", "Default", "Engines", the note when there is one (prefixed by the status when it is not `works`), and a link "Documentation" to the URL. Omit a line whose fact is null.
- Both providers return nothing over the size limit and catch errors as T11 does.

- The hover's link is `docsUrl(facts.url, vscode.env.language)` ([contracts.md](../contracts.md#documentation-links)); test it with a fake language and a locale list passed in.

## Acceptance criteria (write these tests first)
- Given a cursor after `shape=`, when completion is asked, then 63 items of kind EnumMember.
- Given a cursor on `rankdir`, when hover is asked, then markdown that has `graph`, `TB, LR, BT, RL`, `TB`, `dot`, and a link to `https://dot-engine.knowvah.com/docs/direction#rankdir`.
- Given the facts of an attribute with status `ignored`, when formatted, then the note line starts with the status.
- Given a cursor on an unknown attribute, or a document over the size limit, then no hover and no items.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T12): ...`. Tick T12 in #136.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
