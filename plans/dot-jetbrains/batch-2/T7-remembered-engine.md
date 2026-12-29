# T7: Remembered engine

## Task
Remember the engine picked for a file, per project, and answer "which engine lays this file out now".

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/engine/{EngineOverrides.kt,EngineChoice.kt}`, tests, `plugin.xml`

## Reads
`packages/vscode/src/preview-manager.ts:58-87,186-222`, [parity.md](../parity.md) rows 8-9

## Interface and notes
- `EngineOverrides`: project service, `@State(name = "DotEngineOverrides", storages =
  [Storage(StoragePathMacros.WORKSPACE_FILE)])`, a map of file URL to engine. A stored value that is not a built-in
  engine is ignored.
- `EngineChoice.chosen(project, file, text): String` = remembered, else directive, else the setting.
  `EngineChoice.pick(project, file, text, engine)`: picking the engine the file would use without a memory removes the
  entry; any other pick stores it. `EngineChoice.clear(project, file)`. Each change fires `EngineChoice.CHANGED` with
  the file.
- Keep the "store or remove" rule a pure function (`nextOverride(base, picked): String?`).

## Acceptance criteria (write these tests first)
- Given no memory, a directive `neato` and a default of `dot`, when the chosen engine is asked, then it is `neato`.
- Given a remembered `fdp`, when asked, then `fdp`; when `neato` (the directive) is then picked, then the entry is
  removed and the topic fires.
- Given a stored value `bogus`, when read, then it counts as no memory.
- Given two projects, when one remembers an engine for a file, then the other does not see it.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T7): ...`.

**Observability:** N/A.
**Rollback:** Reversible. Revert the commit.
