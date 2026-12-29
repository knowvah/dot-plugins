# T19: Explorer behaviour

## Task
What the explorer tab does over time: title, file changes, engine changes, a layout that runs out of memory, the
controls corner.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/explorer/{ExplorerEditor.kt,ExplorerService.kt,LayoutState.kt}`,
tests

## Reads
`packages/vscode/src/explorer-panel.ts:81-165`, `packages/vscode/src/explorer-layout.ts`,
`packages/vscode/src/explorer-commands.ts:14,75-106`, [parity.md](../parity.md) rows 14, 18-21 and "Wording to keep",
[decisions.md](../decisions.md) "The JCEF trial" (memory row)

## Interface and notes
- `LayoutState`: a plain state machine fed by the page's `layout` and `result` messages and by "the page's process
  ended". It answers: the tab title (`Explore <name>`, plus ` (<engine>)` once a layout has started or finished),
  whether the last open needed a layout, and the `layoutProblem` for the next `open`.
- Process ended while `started`: load the page again; the next `open` carries the out-of-memory message from parity.md
  with that engine. Process ended otherwise: load again, no message. Two pages may share a process (decisions.md), so
  every open explorer must cope with this.
- Document change of the source file (debounce not needed; send once until reloaded): send `changed`. `reload` from
  the page: new version, new `open`.
- `EngineChoice.CHANGED` for this file: if the last open needed a layout, open again with the new engine; if the file
  had its own positions, send nothing and return "kept its own positions" to the caller (T20 shows the message).
- `controls-moved{corner}`: store in `DotSettings.controlsCorner`; every `open` carries the stored corner.
- Write the log lines for layouts here (`laid out with ENGINE in S s`, `cancelled`, `the ENGINE layout ended:
  PROBLEM`).

## Acceptance criteria (write these tests first)
- Given `layout started` with `neato`, when handled, then the tab title becomes `Explore <name> (neato)`.
- Given the page's process ends while a layout runs, when handled, then the page is loaded again and the next `open`
  carries "The <engine> layout ran out of memory. Another engine may manage it: use Select Layout Engine."
- Given the document changes twice, when handled, then `changed` is sent once; given `reload`, then a new version is
  sent and a later change sends `changed` again.
- Given the engine choice changes for a file whose last open needed a layout, when handled, then it is opened again
  with the new engine; given it had its own positions, then nothing is sent and the caller is told.
- Given `controls-moved`, when handled, then the corner is stored and sent with the next `open` of any file.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T19): ...`.

**Observability:** The layout log lines of parity.md. One warn line when a page's process ends during a layout, with
the engine and no contents.
**Rollback:** Reversible. Revert the commit.
