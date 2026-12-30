# T24: Hover documentation and colour swatches

## Task
Quick documentation on attribute names, and a colour swatch in the gutter with the platform's picker.

## Writes
`K/documentation/DotDocumentationProvider.kt`, `K/lang/DotColorProvider.kt`, `K/lang/model/{DotHover.kt,DotColors.kt}`, tests, `plugin.xml`

## Reads
`packages/language/src/{hover.ts,colors.ts}` and their tests, `https://plugins.jetbrains.com/docs/intellij/documentation.html`, the SDK page on `ElementColorProvider` (search the index)

## Interface and notes
- `DotHover.kt` and `DotColors.kt`: plain functions mirroring `hover.ts` and `colors.ts`.
- Documentation: use the documentation API the current SDK page recommends for 2026.2. Render the facts as the VS Code hover does (name, Applies to, Values or Type, Default, Engines, note, a "Documentation" link to the URL).
- Colours: an `ElementColorProvider` on the leaf that holds the colour. `setColorTo` writes `colorText`, quoted, through the document so undo works. A `colorList` with several colours: the provider answers for a leaf with one colour only; journal what you do for lists if the platform cannot place two swatches on one leaf.
- Register with `<lang.documentationProvider language="DOT">` (or the current equivalent) and `<colorProvider>`.

- The "Documentation" link is the Kotlin `docsUrl` of the fact's URL and the IDE's locale ([contracts.md](../contracts.md#documentation-links)), with the same cases as `hover.test.ts`. Fetch the SDK page on localization for the call that gives the IDE's language.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/hover`, when documentation is asked at `<caret>`, then it shows the same facts and the same URL, or nothing when the expected value is null.
- Given each single-colour case in `fixtures/colors`, then the provider's colour for that leaf equals the RGBA.
- Given a picked colour of red with alpha 128 on `color=red`, then the text becomes `color="#ff000080"`, and one undo restores it.
- Given `DotHover` and `DotColors` called with no IDE on every fixture, then the same results as the fixtures.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T24): ...`. Tick T24 in #138.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
