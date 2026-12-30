# T28: 1.1.0: documents, notices, how to regenerate

## Task
Bring the JetBrains documents and version up to date, say how the table is regenerated, and write down what holds each feature to parity.

## Writes
`packages/jetbrains/{README.md,CHANGELOG.md,gradle.properties,esbuild.config.mjs}`, `plugin.xml`, `build.gradle.kts`, root `README.md`, `CONTRIBUTING.md`, `plans/dot-language/parity.md`

## Reads
`packages/jetbrains/README.md` (the sentences on TextMate and "the colours are the same"), `plugin.xml:1-13` (the description), `packages/jetbrains/CHANGELOG.md`, `CONTRIBUTING.md` ("Releasing the JetBrains plugin"), `plans/dot-jetbrains/parity.md` (the form), [decisions.md](../decisions.md#d8-what-parity-means)

## Interface and notes
- README and plugin description: native highlighting with theme colours (Settings, Editor, Color Scheme, DOT); the new features; that another plugin claiming `.dot` or `.gv` takes the file type, with the preview and explorer still working. Remove the claims that highlighting comes from the VS Code grammar and that colours are the same.
- Change log and change notes: 1.1.0, with "highlighting colours change" stated plainly. `gradle.properties`: version 1.1.0.
- Notices: the jar's third-party notices name the attribute table (EPL-2.0), the dot-engine commit and the Graphviz tag, as the VS Code notices do (T15).
- `CONTRIBUTING.md`: a short section "Regenerating the attribute table": when (dot-engine's docs gained or changed a keyword), the command, what to check (`pnpm coverage`, the Gradle tests), and that both extensions then need a release.
- `parity.md`: one row per feature: the TypeScript function, the Kotlin class, the fixture kind that holds them together, and the known differences (syntax error wording, levels named differently, the colour swatch on lists if T24 journaled one).
- Root `README.md`: one line under the JetBrains plugin.
- The Marketplace tags Code Editing, Completion and Inspection are Scott's to add after publishing; list them in the hand-over.

- Before this task: run `node packages/language/scripts/generate-table.mjs <dot-engine's newest main commit>` and look at the "Docs in" line. If it names a language the committed table lacks, keep the regenerated table as a `fix(T2)` commit (moving the pinned commit in the script, `table.test.ts` and decisions), rerun the gates, and journal it. If not, restore the file.

## Acceptance criteria (write these tests first)
- Given `README.md` and the description in `plugin.xml`, then neither says the colours match VS Code or that TextMate is used, and both list completion, inspections, navigation, hover and colours.
- Given `gradle.properties`, then the version is `1.1.0`, with a `1.1.0` entry in `CHANGELOG.md` and matching change notes in the built plugin.
- Given the built jar's notices, then they name the table, EPL-2.0, the dot-engine commit and the Graphviz tag.
- Given `CONTRIBUTING.md`, then it has the command to regenerate the table and the checks to run after.
- Given `parity.md`, then every feature of the epic has a row naming its fixture kind.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `docs(T28): ...`. Tick T28 in #139.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
