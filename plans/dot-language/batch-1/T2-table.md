# T2: Table generator and the generated table

## Task
Write the script that builds `dot-table.json` from dot-engine's catalogue and Graphviz's colour files, run it, commit the table, and give TypeScript a typed reader.

## Writes
`packages/language/scripts/{generate-table.mjs,build-table.mjs,build-table.test.ts}`, `packages/language/data/dot-table.json`, `packages/language/src/{table.ts,table.test.ts,index.ts}`

## Reads
[decisions.md](../decisions.md#d4-the-table-comes-from-dot-engines-catalogue), [contracts.md](../contracts.md#dot-tablejson-generated-by-t2-never-edited-by-hand), `https://raw.githubusercontent.com/knowvah/dot-engine/beb7044388d455d285adccb488e405587b5ea467/docs-site/.vitepress/catalog/schema.ts` (the entry shape) and `docs-site/.vitepress/docs-pages.ts` there (`anchorOf`)

## Interface and notes
- `build-table.mjs` is pure: `buildTable({ catalogue, x11Text, svgText, source })` returns the table. `generate-table.mjs` is the thin shell that fetches and writes; it takes the dot-engine commit and the Graphviz tag as arguments, with the pinned values as defaults.
- Catalogue files: `https://raw.githubusercontent.com/knowvah/dot-engine/<commit>/docs-site/.vitepress/catalog/<kind>.json` for `attribute`, `type`, `shape`, `arrow`, `style`, `color`, `engine`. Colour files: `https://gitlab.com/graphviz/graphviz/-/raw/<tag>/lib/common/color_names` and `svgcolor_names` (lines `name r g b a`; `#` starts a comment).
- Every fetch has a 30 s timeout. A missing field, an unknown `status`, or a colour-name set that differs from the catalogue's `x11` or `svg` list fails the run with a message naming the entry. Never write a partial table.
- URL: `https://dot-engine.knowvah.com/docs/<topic>#<anchor>`; anchor = lower-cased name with each run outside `a-z0-9_` replaced by `-`.
- Leave out the catalogue's `evidence`, `assets` and `noVisibleEffect`. Keep `status` and `statusNote` (as `note`).
- `compass` is written by the generator from a constant: `n ne e se s sw w nw c _`.
- The table file carries `"license": "EPL-2.0"` and the `source` block. Stop condition 5 applies to what you find in the catalogue.
- `table.ts`: typed access, plus `attribute(name)` (exact name) and the lists. Import the JSON; do not read the file system at run time.

## Acceptance criteria (write these tests first)
- Given a catalogue of two attributes, one type with values and two colour lines, when `buildTable` runs, then the output has the contract's shape, the attribute without own values takes its type's, and each `url` is `https://dot-engine.knowvah.com/docs/<topic>#<anchor>`.
- Given a catalogue entry without `appliesTo`, or a colour file whose names differ from the catalogue's list, when `buildTable` runs, then it throws an error naming the entry or the missing names.
- Given the committed table, then it has 187 attributes, 63 shapes and 11 engines; `colors.x11` has 679 names and `colors.svg` 147; `source.engineCommit` is the pinned commit.
- Given `attribute("rankdir")`, then `appliesTo` is `["graph"]`, `values` is `["TB","LR","BT","RL"]`, `default` is `TB` and `url` ends in `/docs/direction#rankdir`.
- Given the same inputs twice, when `buildTable` runs, then the two outputs are byte-equal when written.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T2): ...`. Tick T2 in #134.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
