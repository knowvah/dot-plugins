# Mission: dot-jetbrains, a JetBrains plugin that matches dot-vscode

**Before anything else, read `~/.claude/docs/reference/autonomous-execution.md` in full.** Read it, this file and
`decision-journal.md` again after every compaction.

## Objective

A new plugin in `packages/jetbrains`, "DOT Preview and Explorer" (`com.knowvah.dot`, 1.0.0), that does what
`packages/vscode` 1.9.0 does, feature for feature, on JetBrains IDEs 2026.2 and later, and is ready to sign and
publish on JetBrains Marketplace. **A VS Code feature that is missing is a bug, not a simplification.** The list is
in [parity.md](parity.md).

**Out of scope:** changes to dot-engine or to the source of `core`, `explorer`, `markdown-it`, `vscode` or any other
existing package; IDEs before 2026.2; JetBrains remote development; publishing, tagging and merging (Scott does these).

## Status

Tracking: epic [#105](https://github.com/knowvah/dot-plugins/issues/105). Tick a task's box in its batch issue when the
task is done, and comment there when a stop condition is hit.

| Batch | Tasks | Issue | PR branch (each starts from the one above; the first from `main`) | PR | Done |
|---|---|---|---|---|---|
| [1 Scaffold](batch-1/overview.md) | T1-T4 | #106 | `feature/jetbrains-scaffold` | #127 | [x] |
| [2 Language, settings, engine](batch-2/overview.md) | T5-T8 | #107 | same | #127 | [x] |
| [3 Preview](batch-3/overview.md) | T9-T13 | #108 | `feature/jetbrains-preview` | #128 | [x] |
| [4 Markdown](batch-4/overview.md) | T14-T15 | #109 | `feature/jetbrains-markdown` | #129 | [x] |
| [5 Explorer](batch-5/overview.md) | T16-T20 | #110 | `feature/jetbrains-explorer` | #130 | [x] |
| [6 Real-IDE checks](batch-6/overview.md) | T21-T22 | #111 | `feature/jetbrains-release` | #131 | [x] |
| [7 Release and docs](batch-7/overview.md) | T23-T27 | #112 | same | #131 | [x] |

All tasks inline and in order. Nothing runs in parallel: the tasks share `plugin.xml` and the build files.

In the task files, a bare `plugin.xml`, `dot-textmate.xml`, `dot-markdown.xml` or `build.gradle.kts` is the one in
`packages/jetbrains` (`src/main/resources/META-INF/` for the XML files). "Tests" for a Kotlin file are in the same
package under `packages/jetbrains/src/test/kotlin`; for a TypeScript file, `<name>.test.ts` beside it.

## Commits, branches and pull requests

- **Work branch:** `work/jetbrains`, from `origin/main`, local only. **Never push it.** One unsigned commit per task,
  `feat(T3): ...`, with the trailer `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- **PR branches:** made only when Scott is at the keyboard, because signing needs a touch of his key. Each gets
  **one signed commit** (`git commit -S`) with the tree of its last task and the task list in the body:
  `git checkout -b <branch> <previous PR branch or origin/main>`, `git restore --source=<last task commit> -- .`,
  `git add -A`, `git commit -S`. Check with `git log --format='%h %G?'` before pushing. Five touches in all.
- Every PR targets `main`, says which PR it builds on, says why it is over 400 lines (a new package), and closes its
  batch issues (`Closes #106`, ...). End PR bodies with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- **Allowed** (Scott, 2026-12-28): create and push the five PR branches, open their PRs, create and update the issues.
  **Not allowed:** merge, force-push, tag, publish, run `publish-jetbrains.yml`, create environments or secrets,
  upload to the Marketplace, change any signing setting.
- Do not wait for merges. Fix a failing PR on its own branch with a new signed commit, then merge that branch forward
  (`git merge -S`). No rebasing.
- The repo is public: no email addresses, secrets or graph contents in issues, PRs or commit messages.

## Documents

| File | What |
|---|---|
| [parity.md](parity.md) | Every VS Code feature, where its code is, and the JetBrains form. The definition of done |
| [decisions.md](decisions.md) | D1-D12, operational answers, the JCEF trial's numbers, facts checked in the IDE |
| [protocol.md](protocol.md) | Pages, routes, content policies and messages between Kotlin and the pages |
| [diagrams/component-map.md](diagrams/component-map.md), [diagrams/data-flow.md](diagrams/data-flow.md) | Structure and the three main flows |
| [spike/](spike/) | The trial plugin and its results. The pattern for T10 and T21 |
| [decision-journal.md](decision-journal.md) | Append to it |

`plans/` is tracked in git since 2026-12-28 (Scott), and the repo is public. Commit this folder's changes with the
task they belong to. Nothing private goes in it.

Pattern to copy from: `~/git/knowvah/plantuml-plugins/packages/jetbrains` (read only).

## Environment

- Node: the default is 25, so run `volta run --node 26.3.1 pnpm -r build` (and `-r typecheck`, `-r test`) directly,
  never through a nested `pnpm build`.
- Gradle: in `packages/jetbrains`. Create `local.properties` (gitignored) with
  `platformLocalPath=<home>/Applications/IntelliJ IDEA.app/Contents`, with the home folder written out (build 263, 2026.3). JDK 21 is installed.
- `runIde` and the smoke run open a sandbox IntelliJ window on Scott's screen. Keep runs short, and close what you open.
- Real graphs for T22: `export DOT_EXPLORER_GRAPHS_DIR=~/git/sseely/graphviz-wt/style-tests/share/examples` in each
  shell call. **Never copy `world.gv` contents into the repo, a log, an issue or a PR** (IP addresses, host names).
- `.claude/settings.autonomous.json` was left as it is (see the journal). A Gradle command may ask for permission.

## Quality gates (after every batch, and before each push)

Build first; the rest can then run at the same time.

- command: `volta run --node 26.3.1 pnpm -r build` / pass: exit 0 / on_fail: fix_and_rerun
- command: `volta run --node 26.3.1 pnpm -r typecheck` / pass: exit 0 / on_fail: fix_and_rerun
- command: `volta run --node 26.3.1 pnpm coverage` / pass: exit 0, new files under `packages/jetbrains/src/web` at 90%
  or more, leaving out the `main.ts` files that only connect a page / on_fail: fix_and_rerun
- command: `cd packages/jetbrains && ./gradlew check buildPlugin verifyPluginStructure` / pass: exit 0 / on_fail: fix_and_rerun
- from batch 6: `cd packages/jetbrains && ./gradlew smokeTest` / pass: exit 0 / on_fail: fix_and_rerun
- from T23: `cd packages/jetbrains && ./gradlew verifyPlugin koverVerify` / pass: exit 0 / on_fail: fix_and_rerun
- command: `git diff --name-only <previous batch's last commit>...HEAD` / pass: only the batch's write-sets and
  `plans/dot-jetbrains/` / on_fail: stop

Timing tests in `packages/explorer` fail at high load. Check `uptime` and rerun before calling it a regression.
No linter. The complexity hook applies to TypeScript and Kotlin: 500-line files, 30-line functions, CCN 10, 5 parameters.
Tests first for anything with logic. Kotlin: keep logic in plain functions and classes that tests can call without an
IDE; the classes that touch Swing or JCEF stay thin.

## Stop and ask Scott

1. A file outside the write-sets must change, including any source in `core`, `explorer`, `markdown-it` or `vscode`.
   Never edit dot-engine.
2. A dependency beyond the approved ones is needed (Kotlin, Gradle, IntelliJ Platform Gradle plugin and its test
   framework, JUnit, Kover), or a bundled licence is missing or unexpected.
3. A VS Code feature cannot be built as VS Code has it. Stop; do not drop it.
4. An approved decision (D1-D12, the operational answers) turns out to be wrong.
5. T15: the Markdown fence class is not as inferred, or the obsolete extension point is rejected.
6. The plugin verifier reports a compatibility or internal-API problem that cannot be fixed without losing a feature.
7. A content policy would have to be loosened.
8. The explorer misses a `docs/dot-explorer/design.md` target on a quiet machine. Report the numbers; keep the target.
9. The same check fails after two fixes. State the cause, or what is ruled out.
10. Signing a commit fails. Never change a signing setting.
11. Anything needing the Marketplace account, a secret, a tag, a GitHub environment, or publishing.

## Push forward, and log it

- Wording that VS Code does not fix, colours, icon drawing, toolbar placement, names inside the write-sets, test details.
- Splitting a file or function for the complexity limits.
- Minor and patch versions of approved dependencies.
- Keeping the smoke run local if software WebGL2 cannot run it in CI (D10).
- Waiting for a quiet machine before a timing check. If it stays busy, finish the rest and give Scott the command.

## Result

2026-12-28. All 27 tasks are done, on `work/jetbrains` (local, unsigned, not pushed): 27 task commits and 6 fix
commits. Nothing is pushed, merged, tagged or published, and no pull request is open yet.

2026-12-29. The five pull requests are open, #127 to #131, one signed commit each, each on the one before. #127 to
#130 passed every check on their first run. On #131 the new `jetbrains-smoke` job passed on its first run on a
GitHub runner, and disk space was enough for both IDEs; the `jetbrains` job failed on three tests that needed a
display, fixed by a second signed commit there (`fix(T23)`, journal rows of 2026-12-29). Still nothing is merged,
tagged or published.

### The plugin

- **Zip:** `packages/jetbrains/build/distributions/dot-jetbrains-1.0.0.zip` (1.6 MB, not in git). Build it with
  `volta run --node 26.3.1 pnpm -r build`, then `cd packages/jetbrains && ./gradlew buildPlugin`.
- **Install it:** in any JetBrains IDE 2026.2 or later, **Settings | Plugins**, the gear, **Install Plugin from
  Disk**, pick the zip. Or `./gradlew runIde` for a sandbox IDE that has it.
- This zip is unsigned and is for trying. The one to upload is the signed zip the workflow makes (below).

### Last run of every gate

| Gate | Result |
|---|---|
| `pnpm -r build`, `pnpm -r typecheck` | exit 0 |
| `pnpm coverage` | exit 0. 1,202 tests pass, 14 skipped; 95.46% of lines. Every TypeScript file of the plugin is at 100% except the three `main.ts` that only connect a page |
| `./gradlew check buildPlugin verifyPluginStructure` | exit 0. 338 Kotlin tests (319 in the plugin, 19 in the smoke project). Kotlin line coverage 96.7%, held at 90% |
| `./gradlew verifyPlugin koverVerify` | exit 0. `Compatible` with IU-262.8665.258 (2026.2) and IU-263.9005.84 (2026.3.2). No internal API |
| `./gradlew smokeTest`, installed 2026.3.2, with the large graphs | 10 of 10. `4elt.gv` first view 874 ms, 118.8 fps. `world.gv` 3,244 ms, 117.8 fps |
| `./gradlew smokeTest -PplatformLocalPath=`, 2026.2, with the large graphs | 10 of 10. `4elt.gv` 730 ms, 119.0 fps. `world.gv` 3,458 ms, 117.9 fps |
| Complexity limits (`lizard`) | clean |
| Files changed | the write-sets, `plans/dot-jetbrains/`, and files inside `packages/jetbrains` that a task needed (journaled each time) |

The machine was not idle for the smoke runs (load 10 to 13). The targets are 2 s and 60 fps, and 8 s and 30 fps.

### Parity: where each row is checked

Rows are those of [parity.md](parity.md). Kotlin tests are under `packages/jetbrains/src/test/kotlin/com/knowvah/dot/`,
page tests under `packages/jetbrains/src/web/`. "Smoke" is `./gradlew smokeTest`, in a real IDE.

| # | Feature | Checked by |
|---|---|---|
| 1 | Language, grammar, comments, pairs | `lang/DotHighlightingTest` (file type for `.dot` and `.gv`; keywords, strings and comments; Comment Line writes `//`; `{` gets its `}`), `scripts/textmate-bundle.test.ts` (the two VS Code files, byte for byte), `lang/DotTextMateBundleProviderTest`. Smoke: the plugin logs no warning, so a real IDE found the grammar. Block comments and surrounding pairs come from the same file and are **by hand** |
| 2 | Preview beside the source | `preview/DotPreviewEditorProviderTest` (5). Smoke: preview of `small.dot` |
| 3 | SVG, error text with line and column, the fallback | `preview/page.test.ts` ("shows the drawing and reports it", "shows the engine's message with line and column for a syntax error", "says the graph failed to render when the worker gives no reason"), `preview/render-request.test.ts`. Smoke: `small.dot` draws, `broken.dot` reports an error |
| 4 | Worker ended at the timeout | `preview/page.test.ts` ("is ended at the timeout, says so and reports it", "ignores an answer that comes after the timeout"), `PreviewControllerTest.testATimedOutRenderIsPassedOnWithTheFile` |
| 5 | 200 ms debounce, stale render dropped | `PreviewControllerTest.testThreeChangesInARowGiveOneRenderWithTheNewestText`, `preview/page.test.ts` ("drops a text that arrives for an older render", "ends the running worker, and only the newer one is shown and reported"). The number is the constant `DEBOUNCE_MS` |
| 6 | Engine shown | `SelectEngineActionTest` (`testTheToolbarButtonReadsTheEngineInUse`, `...FollowsAPick`, `...ShowsTheSettingWhenTheFileNamesNoEngine`). Seen in `runIde` (journal, T12) |
| 7 | No scripts from the graph; images from `data:` only | `web/PageServerTest` ("the preview page carries exactly the preview's policy", "a page may only go to its own origin", "each answer of a page has a new nonce"), `preview/page.test.ts` ("shows an error as text, never as markup") |
| 8 | Engine order | `engine/EngineCasesTest` and `src/web/engine-cases.test.ts`: one table of cases, run against the Kotlin port and against `packages/vscode/src/preview.ts`. `EngineDirectiveTest`, `EngineChoiceTest` |
| 9 | Select Layout Engine | `SelectEngineActionTest` (13), `SelectEngineListTest` (5), `PreviewControllerTest.testAnEngineChangeForThisFileGivesOneRenderWithThatEngine`, `ExplorerEditorTest.testANewEngineForTheFileLaysItOutAgain`. Smoke: `engine.dot` is laid out with neato. Opening the list with the mouse is **by hand** |
| 10 | Warning and quick fix | `diagnostics/EngineConflictAnnotatorTest` (10), `ConflictRulesTest` (6). Seen in `runIde` (journal, batch 3) |
| 11 | Settings | `settings/DotSettingsTest`, `DotConfigurableTest`, `SettingsRulesTest`, `PreviewControllerTest.testASettingsChangeGivesOneRenderWithTheNewSettings` |
| 12 | Markdown | `markdown/bridge.test.ts` (33), `fence-info.test.ts`, `DotMarkdownExtensionTest`, `DotMarkdownResourcesTest`. Smoke: the Markdown preview of `doc.md` draws 1 diagram |
| 13 | Open in Explorer, three places | `actions/OpenInExplorerActionTest` (8) |
| 14 | One tab per file, its title, kept when hidden | `explorer/ExplorerServiceTest` (one tab, the same tab again, the engine in the title), `ExplorerVirtualFileTest`, `LayoutStateTest` (title). That a hidden tab keeps its page is **by hand** |
| 15 | Explorer content policy | `web/PageServerTest` ("the explorer page carries exactly the explorer's policy"). Smoke: three files open under it, and a violation would be a warning, which fails the run |
| 16 | Unsaved edits reach the page | `explorer/ExplorerFileTest.testTheTextSentIsTheDocumentsWithUnsavedEdits`, `FileVersionsTest`, `ExplorerControllerTest` |
| 17 | Layout with the preview's engine, Cancel | `explorer/layouts.test.ts` (10), `layout-request.test.ts`, `explorer/page.test.ts` ("uses the engine that came with the file it is for", "is ended by Cancel, and says so"). Smoke: `small.dot` laid out with dot, `engine.dot` with neato. Cancel during a long layout is **by hand** |
| 18 | Layout limits | `explorer/layouts.test.ts` ("is given two hours, then ended"), `LayoutStateTest` and `ExplorerControllerTest` ("when the page's process ends during a layout, the next open says the engine ran out of memory"). The 3,760 MB limit was measured in the trial. No test ends a real page's process (journal, T21) |
| 19 | File changed, Reload, Layout cancelled | `explorer/page.test.ts` ("shows the bar for a change, and fetches nothing", "asks for the file on Reload, and hides the bar once it is told to open"), `ExplorerEditorTest.testTypingInTheFileTellsThePageOnce`, `web/PageServerTest` |
| 20 | Engine change in the explorer | `actions/SelectEngineInExplorerTest` (5), `ExplorerControllerTest` ("a new engine lays the file out again if it needed a layout", "a new engine does nothing to a file with positions of its own, and says so") |
| 21 | Controls corner | `ExplorerServiceTest.testWhereTheControlsWerePutIsKeptForAllFiles`, `DotSettingsTest.testTheControlsCornerIsHeldWithoutFiring`, `explorer/page.test.ts` ("starts the controls where Kotlin says, and reports where they go"). Dragging them is **by hand** |
| 22 | The offer, once per file | `explorer/ExplorerOffersTest` (8), `ExplorerOfferNotifierTest` (8), `ExplorerServiceTest.testAFileOpenedInTheExplorerIsNeverOffered` |
| 23 | Log, never file contents | `explorer/ExplorerLogTest` (19), `ExplorerControllerTest` ("each report of the page is one line, with the file's name and nothing of its contents"). Seen: the log of a run with the real graphs holds sizes, times and counts only (journal, T22) |
| 24 | Third-party notices | `packages/jetbrains/esbuild.config.test.ts` (3). Seen: `THIRD_PARTY_NOTICES.txt` is in the plugin's jar |
| 25 | No 50 MB limit | `explorer/ExplorerFileTest.testAFileTheIdeDoesNotLoadWholeIsReadFromDisk` |

Each sentence of "Wording to keep" is in the code and in at least one test (searched, string by string).

### To try by hand

Nothing here failed; nobody has done it, because it needs your mouse and eyes.

1. Type in a `.dot` file: the preview follows after a short pause. Look at the colours in a light and a dark theme.
2. Click `Engine: dot` above the editor, pick another engine, and pick the first again.
3. Comment a selection with a block comment, and wrap a selection in quotes or braces.
4. Open `4elt.gv`, take the offer, pan, zoom, search, press `F` and click a node. Drag the controls to another
   corner, close the tab and open it again.
5. Open a large file without positions in the explorer and press Cancel while it is laid out.
6. Switch from an explorer tab to another tab and back: it should not load again.
7. A Markdown file with a ```` ```dot ```` block; change the default engine in **Settings | Tools | DOT**.
8. Windows, if one is at hand. Every run so far was on macOS or in a Linux container.

### To publish, in this order

1. **Pull requests.** Open since 2026-12-29: #127 (T1-T8), #128 (T9-T13), #129 (T14-T15), #130 (T16-T20) and #131
   (T21-T27), each on the one before. Merge them in that order.
2. **Signing key.** The two `openssl` commands in
   [CONTRIBUTING.md](../../CONTRIBUTING.md#secrets-and-the-signing-key), in a folder outside any repository. The key
   keeps its passphrase (Scott, 2026-12-29).
3. **Secrets and environment.** Four organization secrets of `knowvah`, readable by this repository (Scott,
   2026-12-29: other repositories will hold JetBrains plugins too): `JETBRAINS_CERTIFICATE_CHAIN` (the text of
   `chain.crt`), `JETBRAINS_PRIVATE_KEY` (the text of `private_encrypted.pem`), `JETBRAINS_PRIVATE_KEY_PASSWORD` (its
   passphrase) and `JETBRAINS_PUBLISH_TOKEN` (a token of the vendor account). The files as they are, not Base64:
   tried here, a Base64 certificate fails the signature check. The environment `jetbrains-marketplace` holds no
   secrets; limit it to `main` and the tags `dot-jetbrains-v*`.
4. **Signed zip.** Run **Publish JetBrains Plugin** on `main` with "package only" ticked. It ends with the artifact
   `dot-jetbrains-1.0.0-signed`.
5. **First upload, by hand.** Unpack the artifact once, sign in to JetBrains Marketplace, **Upload plugin**, vendor
   Knowvah, Inc. The plugin id `com.knowvah.dot` is fixed from then on. Screenshots can be added on the plugin's page
   after the upload; the listing's text and icons are in the zip.
6. **Later versions.** Raise `pluginVersion`, add a `CHANGELOG.md` entry, then run the workflow with "package only"
   unticked or push a `dot-jetbrains-v<version>` tag.

The publish workflow has never run: its environment and secrets are yours to make. Its two shell steps and the
Gradle signing tasks were run here, the latter with a throwaway key that is deleted.

### Open, for you to decide

No stop condition is open. These are the judgment calls a reviewer might make differently; each has a journal row.

- **CI disk.** The `jetbrains` job and the publish workflow hold two IDEs, about 12 GB on a runner that promises
  14 GB. The usual free-disk step needs `sudo`, which your guard hook blocks, so it is not there (T23, T25).
  2026-12-29: the first run of the `jetbrains` job on #131 had room for both. The publish workflow has not run.
- **`jetbrains-smoke` in CI** runs on a real runner for the first time when PR 5 is pushed. If software WebGL2 fails
  there, the job comes out and the smoke run stays a local release check (batch 6). 2026-12-29: it passed there on
  its first run, eight checks and the two speed checks skipped for want of the graphs. The job stays.
- **PRs 1 to 4 hold defects that PR 5 fixes:** a zip compiled against a newer IDE than 2026.2, a Kotlin API level above
  the IDE's, one internal API call, and 30 frames a second on 2026.2. All four were found by the verifier and the
  2026.2 smoke run in batch 7 (T23, T10 fix). Nothing should be released from a state between the PRs.
- **The build compiles against 2026.2 always,** not against the installed IDE as the brief's Environment note says.
  `plantuml-plugins/packages/jetbrains`, the pattern, may have the same fault (T23).
- **Frame rate.** The plugin asks for 120 on 2026.2; 60 is one constant away (T10 fix).
- **Crash guard.** A file whose page ends twice while opening, or within 5 s of drawing, is not opened a third
  time (T19 and its fix).
- **Links in a preview's drawing** do not open; in VS Code they open in the browser (T10).
- **The IDE's banner** "Plugins supporting *.dot files found" shows for a `.dot` file, a side effect of D3 (T13).
- **The spell checker** underlines Graphviz attribute names (T11).
- **Root `vitest.config.ts`** should exclude `packages/jetbrains/src/main/**` and `src/test/**`: `pnpm coverage`
  prints a parse warning for each file there and still exits 0. The file is outside the write-sets (batch 1).
- **The eight older folders under `plans/`** are untracked; the PR commits add `plans/dot-jetbrains` only (PR 1).
- **Publish workflow:** a version waiting for approval may not be in the Marketplace's public list, so a second run
  for it fails at the upload instead of reporting it (T25). `package.json`'s version and `pluginVersion` are kept
  alike by hand.
- **No test ends a real page's process** (T21), and Windows and Gateway are untested (T26).
- **`plugin.xml`** keeps a short description that the build replaces (T24).

### Known differences from VS Code

In the plugin's [README](../../packages/jetbrains/README.md#limits-and-differences-from-the-vs-code-extension): the
engine on a button and always shown; no keyboard shortcut for the preview; links in a file's preview do not open; a
worker's stack is half as deep, so a very deep graph may fail here; a layout's memory ends at about 3.7 GB, not
4 GB; no 50 MB limit; Markdown blocks are drawn on the preview's own thread, as in VS Code; the spell checker;
the IDE's log in place of an output channel; Gateway untested.

### Summary

- **Tasks:** 27 of 27.
- **Decisions:** 254 journal rows. The ones to review are the list above.
- **Gates:** all pass at the tip of `work/jetbrains`; see the table.
- **Not done, by the brief:** pull requests (they wait for your key), merging, the environment and secrets, the
  first upload, publishing.
