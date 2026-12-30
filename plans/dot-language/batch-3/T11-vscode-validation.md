# T11: Checks and quick fixes, two settings

## Task
Show the package's diagnostics in VS Code, offer their fixes, and add the two settings.

## Writes
`packages/vscode/src/language/{validation.ts,validation.test.ts,limits.ts,register.ts}`, `packages/vscode/src/extension.ts`, `packages/vscode/package.json`, `packages/vscode/test/helpers/fake-vscode.ts`, `pnpm-lock.yaml`

## Reads
[contracts.md](../contracts.md#limits), [decisions.md](../decisions.md#d6-levels-and-switches), `packages/vscode/src/preview-manager.ts:24,92-96,248-262` (the existing collection, debounce and code action), `packages/vscode/src/extension.ts:60-94`, `https://code.visualstudio.com/api/language-extensions/programmatic-language-features`

## Interface and notes
- Add `@knowvah/dot-language` as a `workspace:*` dev dependency, as the other workspace packages are; esbuild bundles it.
- `register.ts` exports `registerLanguageFeatures(context)`; `extension.ts` calls it once. T12-T14 add their providers there.
- A second diagnostic collection, `dot-language`, with `source` `dot-language`. The existing collection `dot` and its code action are not touched (stop condition 7).
- Validate on open and on change, 200 ms after the last edit, per document; clear on close. Skip documents over `MAX_LANGUAGE_BYTES` (`limits.ts`).
- Keep the conversion pure: `toVsDiagnostics(diagnostics, positionAt)` and `toCodeActions(...)` are functions tested without the fake.
- Settings: `dot.validate.enabled` and `dot.validate.unknownAttributes`, both boolean, default true, with descriptions. A change re-validates open documents.
- A thrown error is caught at the provider boundary, logged once through the extension's existing logging, and shows nothing.

## Acceptance criteria (write these tests first)
- Given an open DOT document `digraph { a -- b }`, when 200 ms pass after the last edit, then the collection `dot-language` holds one Error on the range of `--`, and the collection `dot` is as it was.
- Given that diagnostic, when code actions are asked for its range, then one quick fix whose edit turns the text into `digraph { a -> b }`.
- Given `dot.validate.enabled` false, then the collection is empty; given `dot.validate.unknownAttributes` false, then no `unknown-attribute` and the other checks still report.
- Given a document of `MAX_LANGUAGE_BYTES + 1` bytes, then no diagnostics; given `diagnose` throws, then the collection is cleared and the error is logged.
- Given levels `error`, `warning` and `hint`, when converted, then severities Error, Warning and Information.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T11): ...`. Tick T11 in #136.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
