# T19: Colour settings page, comments, brackets, quotes

## Task
The small editor features a language is expected to have.

## Writes
`K/lang/{DotColorSettingsPage.kt,DotCommenter.kt,DotBraceMatcher.kt,DotQuoteHandler.kt}`, tests, `plugin.xml`

## Reads
`packages/vscode/language-configuration.json` (what VS Code does: comments, brackets, auto-closing pairs), `https://plugins.jetbrains.com/docs/intellij/syntax-highlighting-and-error-highlighting.html`, `https://plugins.jetbrains.com/docs/intellij/additional-minor-features.html`

## Interface and notes
- Color Scheme page "DOT": one entry per text attribute key from T18, with a demo text that shows each.
- Commenter: line prefix `//`, block `/* */`. Brace matcher: `{ }` (structural) and `[ ]`. Quote handler: `"`.
- These replace what the TextMate bundle's language configuration gave in 1.0.0: comment toggle and bracket pairs must still work (stop condition 7).

## Acceptance criteria (write these tests first)
- Given the DOT colour settings page, then it lists every key from T18 and its demo text lexes without a bad character.
- Given a line `a -> b`, when "comment with line comment" runs, then it is `// a -> b`; run again, then `a -> b`.
- Given a cursor at `{`, then the matching `}` is found; the same for `[` and `]`.
- Given a typed `"` at an empty place, then `""` with the cursor between; given a typed `"` before the closing quote, then it is typed over.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T19): ...`. Tick T19 in #137.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
