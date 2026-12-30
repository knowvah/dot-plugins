# T1: Package, fixture loader, messages file

## Task
Create the private package `@knowvah/dot-language`, the loader that reads fixture cases, and the messages file with its formatter.

## Writes
`packages/language/{package.json,tsconfig.json,tsconfig.build.json,tsup.config.ts,README.md}`, `packages/language/src/{index.ts,messages.ts,messages.test.ts}`, `packages/language/data/messages.json`, `packages/language/test/helpers/{fixtures.ts,fixtures.test.ts}`, `packages/language/fixtures/README.md`, `pnpm-lock.yaml`

## Reads
[decisions.md](../decisions.md#d2-packageslanguage), [contracts.md](../contracts.md#fixtures), `packages/markdown-it/{package.json,tsconfig.json,tsconfig.build.json,tsup.config.ts}` (the pattern), `release-please-config.json`, `.release-please-manifest.json`, `vitest.config.ts`

## Interface and notes
- First commit on `work/dot-language`, before this task: `docs(plan): add the dot-language brief`.
- Copy the build and test setup of `packages/markdown-it`: `build`, `typecheck` and `test` scripts, so `pnpm -r build`, `pnpm -r typecheck` and the root `pnpm coverage` pick the package up with no change to root files.
- `"private": true`, version `0.0.0`, licence MIT. Do not add it to the release-please files.
- `messages.json` starts with the ids in [contracts.md](../contracts.md#messagesjson-hand-written-t1-creates-it-t6-fills-it); T6 may reword them once.
- `message(id, ...args)` replaces `{0}`, `{1}`; an unknown id throws (a programmer error).
- The loader: `cases(kind)` returns `{ name, text, caret, expected }[]`; `caret` is the offset of `<caret>` (removed from `text`), or null.
- `fixtures/README.md` states the fixture table from the contracts, and that the Kotlin tests read the same files.

## Acceptance criteria (write these tests first)
- Given a fresh checkout, when `pnpm install`, `pnpm -r build` and `pnpm -r typecheck` run, then each exits 0 and `packages/language` is among the packages built.
- Given `release-please-config.json` and `.release-please-manifest.json`, when read, then neither names `packages/language`, and its `package.json` has `"private": true`.
- Given a kind folder holding `a.gv` (with one `<caret>`) and `a.json`, when `cases(kind)` runs, then it returns one case whose text has no marker, whose `caret` is the marker's offset, and whose `expected` is the parsed JSON.
- Given `message("unknown-attribute", "colour")`, then the result is the text with `{0}` replaced; given an id that is not in the file, then it throws an error naming the id.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T1): ...`. Tick T1 in #134.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
