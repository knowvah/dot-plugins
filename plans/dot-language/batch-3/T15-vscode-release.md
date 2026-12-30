# T15: Real-editor checks and the 1.10.0 release notes

## Task
Check the features in a real VS Code, and bring the version, documents and notices up to date.

## Writes
`packages/vscode/test/vscode/suite.ts`, `packages/vscode/{package.json,README.md,CHANGELOG.md,esbuild.config.mjs}`, root `README.md`

## Reads
`packages/vscode/test/vscode/suite.ts` (how the existing checks are written), `packages/vscode/esbuild.config.mjs:60-80` (the notices), `packages/vscode/CHANGELOG.md` (the form of an entry), [decisions.md](../decisions.md#d4-the-table-comes-from-dot-engines-catalogue)

## Interface and notes
- Add to the real-editor suite: open a `.gv` file with a wrong edge operator and wait for a `dot-language` diagnostic; ask the completion provider after `shape=` (`vscode.executeCompletionItemProvider`) and expect `box`; ask document symbols and expect the graph.
- Notices: the bundled table is EPL-2.0 data from dot-engine and Graphviz. Make the generated `THIRD_PARTY_NOTICES.txt` say so, with the commit and tag from the table's `source`. The file itself is gitignored; change how it is built.
- README: a "Language features" section listing completion, the checks (with the two settings), navigation, hover and colours. Change log: a 1.10.0 entry. `package.json`: version 1.10.0; add keywords that fit.
- Root `README.md`: one line under the VS Code extension.
- Journal the size of `dist/extension.js` before and after.

- Before this task: run `node packages/language/scripts/generate-table.mjs <dot-engine's newest main commit>` and look at the "Docs in" line. If it names a language the committed table lacks, keep the regenerated table as a `fix(T2)` commit (moving the pinned commit in the script, `table.test.ts` and decisions), rerun the gates, and journal it. If not, restore the file.

## Acceptance criteria (write these tests first)
- Given the real-editor suite, when a `.gv` file holding `digraph { a -- b }` opens, then a diagnostic with source `dot-language` appears within the suite's wait, and completion after `shape=` includes `box`.
- Given the build, when `THIRD_PARTY_NOTICES.txt` is written, then it names the attribute table, EPL-2.0, the dot-engine commit and the Graphviz tag.
- Given `package.json`, then the version is `1.10.0` and `CHANGELOG.md` has a `1.10.0` entry listing completion, checks, navigation, hover and colours.
- Given the existing real-editor checks (preview, explorer, Markdown), then they pass unchanged.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T15): ...`. Tick T15 in #136.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
