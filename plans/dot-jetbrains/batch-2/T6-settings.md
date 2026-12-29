# T6: Settings

## Task
The three settings and the explorer's controls corner, stored IDE-wide, with a page under Settings > Tools.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/settings/{DotSettings.kt,DotConfigurable.kt}`, tests, `plugin.xml`

## Reads
`packages/vscode/package.json` (configuration), `packages/vscode/src/preview-manager.ts:34-56`,
[parity.md](../parity.md) row 11, [decisions.md](../decisions.md) "Stored state"

## Interface and notes
- `DotSettings` is an application service with `@State(name = "DotSettings", storages = [Storage("dot.xml")])`. State
  keys, a contract from 1.0.0: `defaultEngine`, `renderTimeoutSeconds`, `useCurrentColor`, `explorerControlsCorner`.
- Output: `DotSettings.getInstance()`, `defaultEngine(): String` (normalized and checked against `Engines.BUILTIN`,
  else `dot`), `renderTimeoutMs(): Long` (seconds, at least 1, times 1000), `useCurrentColor: Boolean`,
  `controlsCorner: String?`, and a message-bus topic `DotSettings.CHANGED` fired after a change.
- `DotConfigurable`: a combo box of the 11 engines, a number field (at least 1), a check box. Use the descriptions
  from the VS Code `package.json`, without Markdown. Registered as `applicationConfigurable` under `tools`, display
  name `DOT`.
- Keep the validation in plain functions so the tests need no IDE; a light platform test covers load, change and the
  topic.

## Acceptance criteria (write these tests first)
- Given a fresh IDE, when the settings are read, then they are `dot`, 60 000 ms and false, and the corner is null.
- Given a stored engine `bogus` or a timeout of 0, when read, then the engine is `dot` and the timeout 1000 ms.
- Given the settings page, when a value is changed and applied, then the state holds it and the topic fires once.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T6): ...`.

**Observability:** N/A: no logging; never log setting values that could hold paths (none do).
**Rollback:** Reversible. Revert the commit.
