# T10: Hover facts and colours

## Task
Give the facts shown on hover over an attribute name, and find the colours in a file with their RGBA values.

## Writes
`packages/language/src/{hover.ts,hover.test.ts,colors.ts,colors.test.ts,index.ts}`, `packages/language/fixtures/hover/*`, `packages/language/fixtures/colors/*`

## Reads
[decisions.md](../decisions.md#d4-the-table-comes-from-dot-engines-catalogue), [contracts.md](../contracts.md#colours), `https://dot-engine.knowvah.com/docs/colors`

## Interface and notes
- `hoverAt(model, offset)`: when the offset is on the name of a known attribute, return its range and the facts `{ name, appliesTo, values, type, default, engines, status, note, url }` straight from the table. Unknown attribute, or anywhere else: null. Each editor formats the facts itself.
- `colorsIn(model)`: for sites whose attribute has type `color` or `colorList`. Forms: `#rrggbb`, `#rrggbbaa`, `h,s,v` and `h s v` (0 to 1), an x11 name (case ignored), `/svg/name`, `transparent`. Check the forms against the docs page. A form you cannot resolve gives no entry.
- `colorText(rgba)` as in the contracts.
- `docsUrl(url, language, locales = table.docsLocales)` in `hover.ts`: the rule and its cases are in [contracts.md](../contracts.md#documentation-links). The facts keep the English `url`.
- Write at least 5 hover cases and 8 colour cases.

## Acceptance criteria (write these tests first)
- Given each case in `fixtures/hover` and `fixtures/colors`, then the result equals the expected value.
- Given a cursor on `rankdir` in `digraph { rankdir=LR }`, then facts with `appliesTo` `["graph"]`, the four values, default `TB`, engines `["dot"]` and a URL ending `/docs/direction#rankdir`.
- Given `a [color="red:blue;0.5"]`, then two colours, with the ranges of `red` and `blue` and the RGBA values 255,0,0,255 and 0,0,255,255.
- Given `#ff000080`, then alpha 128; given `0.0 1.0 1.0`, then 255,0,0,255; given `/accent3/1`, then no entry.
- Given `colorText([255,0,0,255])`, then `#ff0000`; given `[255,0,0,128]`, then `#ff000080`.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T10): ...`. Tick T10 in #135.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
