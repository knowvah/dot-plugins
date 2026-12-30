# Batch 3: VS Code 1.10.0

Issue #136. PR 2, branch `feature/dot-language-vscode`. Work on `work/dot-language`.

Thin providers over the package. Everything in dot-vscode 1.9.0 keeps working as it does.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T11 | [Checks and quick fixes, two settings](T11-vscode-validation.md) | inline | `packages/vscode/src/language/{validation.ts,validation.test.ts,limits.ts,register.ts}`, `packages/vscode/src/extension.ts`, `packages/vscode/package.json`, `packages/vscode/test/helpers/fake-vscode.ts`, `pnpm-lock.yaml` | T6 | [ ] |
| T12 | [Completion and hover](T12-vscode-completion-hover.md) | inline | `packages/vscode/src/language/{completion.ts,completion.test.ts,hover.ts,hover.test.ts,register.ts}`, `packages/vscode/test/helpers/fake-vscode.ts` | T7, T10, T11 | [ ] |
| T13 | [Outline, folding, go to, usages, rename](T13-vscode-navigation.md) | inline | `packages/vscode/src/language/{symbols.ts,symbols.test.ts,folding.ts,folding.test.ts,navigation.ts,navigation.test.ts,register.ts}`, `packages/vscode/test/helpers/fake-vscode.ts` | T8, T9, T12 | [ ] |
| T14 | [Colour swatches and picker](T14-vscode-colors.md) | inline | `packages/vscode/src/language/{colors.ts,colors.test.ts,register.ts}`, `packages/vscode/test/helpers/fake-vscode.ts` | T10, T13 | [ ] |
| T15 | [Real-editor checks and the 1.10.0 release notes](T15-vscode-release.md) | inline | `packages/vscode/test/vscode/suite.ts`, `packages/vscode/{package.json,README.md,CHANGELOG.md,esbuild.config.mjs}`, root `README.md` | T14 | [ ] |

The tasks run in the order of the table. Several write the same shared file (`src/index.ts`, `register.ts`, `plugin.xml`): never run two at once.

**After the batch:** Run the gates, `test:vscode` included. Open a `.gv` file in the Extension Development Host for a short check by hand: a wrong edge operator, its fix, completion after `shape=`, hover, rename; journal what you saw. Tick T11-T15 in #136. PR 2: one signed commit holding T11-T15 on PR 1 (`Closes #136`).
