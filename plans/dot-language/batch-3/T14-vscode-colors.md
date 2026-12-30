# T14: Colour swatches and picker

## Task
Show a swatch beside each colour and write the picked colour back.

## Writes
`packages/vscode/src/language/{colors.ts,colors.test.ts,register.ts}`, `packages/vscode/test/helpers/fake-vscode.ts`

## Reads
[contracts.md](../contracts.md#colours), `https://code.visualstudio.com/api/language-extensions/programmatic-language-features`

## Interface and notes
- A `DocumentColorProvider`: `provideDocumentColors` from `colorsIn` (RGBA 0-255 to 0-1), `provideColorPresentations` returning one presentation, `colorText`, quoted when the original value was quoted or the new text needs it (`#` always needs quotes in DOT).
- Nothing over the size limit.

## Acceptance criteria (write these tests first)
- Given `a [color=red]`, then one colour information with red 1, green 0, blue 0, alpha 1 on the range of `red`.
- Given the picker returns red with alpha 1, then the presentation's edit writes `"#ff0000"`; given alpha 0.5, then `"#ff000080"`.
- Given `color="red:blue"`, then two colour informations.
- Given a file that sets `colorscheme` and uses `/accent3/1`, then no colour information for it.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T14): ...`. Tick T14 in #136.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
