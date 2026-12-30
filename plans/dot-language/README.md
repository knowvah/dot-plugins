# Mission: dot-language, native DOT language support in VS Code and JetBrains

**Before anything else, read `~/.claude/docs/reference/autonomous-execution.md` in full.** Read it, this file and
`decision-journal.md` again after every compaction.

## Objective

Completion, checks with quick fixes, and code navigation for `.dot` and `.gv` files, the same in both editors:
dot-vscode 1.10.0 and dot-jetbrains 1.1.0. A new private package, `packages/language`, holds the TypeScript
implementation that VS Code uses; JetBrains gets the same lexer, parser and analysis in Kotlin. One set of fixtures
and one attribute table hold the two together. **A feature that one editor lacks, or answers differently, is a bug.**

Doc links follow the editor's language where dot-engine's docs have it (Scott, 2026-12-29, during T2; see
[contracts.md](contracts.md#documentation-links)).

**Out of scope:** a formatter; anything inside HTML-like labels; hover on values; an inspection for attributes
dot-engine ignores; DOT highlighting inside Markdown fences in JetBrains; changes to dot-engine
or to the source of `core`, `explorer`, `markdown-it`, `react` or the site plugins; publishing, tagging and merging.

## Status

Tracking: epic [#133](https://github.com/knowvah/dot-plugins/issues/133). Tick a task's box in its batch issue when
the task is done, and comment there when a stop condition is hit.

| Batch | Tasks | Issue | PR branch (each starts from the one above; the first from `main`) | PR | Done |
|---|---|---|---|---|---|
| [1 Language package: text](batch-1/overview.md) | T1-T5 | #134 | `feature/dot-language-core` | #142 | [x] |
| [2 Language package: analysis](batch-2/overview.md) | T6-T10 | #135 | same | | [x] |
| [3 VS Code 1.10.0](batch-3/overview.md) | T11-T15 | #136 | `feature/dot-language-vscode` | #143 | [x] |
| [4 JetBrains language core](batch-4/overview.md) | T29, T16-T19 | #137 | `feature/dot-language-jetbrains-core` | #144 | [x] |
| [5 JetBrains checks and completion](batch-5/overview.md) | T20-T24 | #138 | `feature/dot-language-jetbrains` | #145 | [x] |
| [6 JetBrains navigation and 1.1.0](batch-6/overview.md) | T25-T28 | #139 | same | | [x] |

All tasks inline and in order. Nothing runs in parallel: the tasks of a batch share `src/index.ts`, `extension.ts`
or `plugin.xml`, and the Kotlin port needs the TypeScript it mirrors in the same head. T29 was added last and runs
first in batch 4.

In the task files, `K/` is `packages/jetbrains/src/main/kotlin/com/knowvah/dot/`, and a bare `plugin.xml` or
`build.gradle.kts` is the one in `packages/jetbrains` (`src/main/resources/META-INF/` for the XML). "Tests" for a
Kotlin file are in the same package under `packages/jetbrains/src/test/kotlin`; for a TypeScript file,
`<name>.test.ts` beside it.

## Documents

| File | What |
|---|---|
| [decisions.md](decisions.md) | The nine decisions and the operational answers |
| [contracts.md](contracts.md) | Fixtures, the table, messages, the TypeScript surface, the rules both editors follow |
| [diagrams/component-map.md](diagrams/component-map.md), [diagrams/data-flow.md](diagrams/data-flow.md) | Structure, and the two main flows |
| [decision-journal.md](decision-journal.md) | Append to it |

`plans/` is tracked in git and the repo is public. The first commit on the work branch is
`docs(plan): add the dot-language brief`, holding this folder. After that, commit this folder's changes with the task
they belong to. Nothing private goes in it. Do not add the older untracked `plans/` folders to any commit.

## Commits, branches and pull requests

- **Work branch:** `work/dot-language`, from `origin/main`, local only. **Never push it.** One unsigned commit per
  task, `feat(T3): ...`, with the trailer `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- **PR commits are signed by Scott, not by you.** His key needs a PIN. When all batches pass the gates (or earlier,
  if he is at the keyboard), write one shell script in the session's scratchpad folder that he runs in his own
  terminal. For each PR, in order, it does:
  1. `tree=$(git rev-parse <last task commit of the PR>^{tree})`
  2. `commit=$(git commit-tree -S -p <parent> -F <message file> "$tree")`, where the parent is the commit made for
     the PR before, or `origin/main` for the first.
  3. `git branch <PR branch> "$commit"`, then check: the tree equals the source tree, the parent is right, there is
     one commit, and `git log -1 --format=%G?` prints `G`. Stop before any push if a check fails.
  4. `git push origin refs/heads/<PR branch>:refs/heads/<PR branch>` and
     `gh pr create --base main --head <PR branch> --title ... --body-file ...`.
  Run the script first in a scratch clone with `DRY_RUN=1` and a throwaway key. Four PIN entries in all.
- If `origin/main` has commits the work branch lacks, merge it into the work branch and rerun the gates before
  writing the script. `git diff <parent> <last task commit>` must show only that PR's batches.
- Every PR targets `main`, says which PR it builds on, says why it is over 400 lines, and closes its batch issues
  (`Closes #134`, ...). End PR bodies with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- A failing PR is fixed on the work branch, then by a second signed commit on its PR branch, made the same way.
- **Allowed:** create and push the four PR branches through the script, open their PRs, create and update issues.
  **Not allowed:** merge, force-push, tag, publish, run a publish workflow, create environments or secrets, upload
  to a marketplace, change any signing setting, run anything with `sudo`.
- The repo is public: no email addresses, secrets, home-folder paths or graph contents in issues, PRs or commits.

## Environment

- Node: the default is 25, so run `volta run --node 26.3.1 pnpm ...` directly, never through a nested `pnpm build`.
- Gradle: in `packages/jetbrains`; `local.properties` (gitignored) names the installed IDE. JDK 21 is installed.
- `runIde`, the smoke run and `test:vscode` open a window on Scott's screen. Keep runs short. Close only what you
  started, by process id. Never touch his own IDEs or their `cef_server` processes.
- The CI runner has no display. Before the PR script, run the Kotlin tests once with
  `JAVA_TOOL_OPTIONS=-Djava.awt.headless=true ./gradlew :test` (`:test`, not `test`).
- Speed tests generate their graphs. Never copy a real graph, or any line of one, into the repo, a log or an issue.
- `.claude/settings.autonomous.json` was left as it is (see the journal). A Gradle command may ask for permission.
- dot-engine: read the installed package, its public repo and its site. Never edit it. If this work needs a change
  there, stop and tell Scott.

## Quality gates (after every batch, and before the PR script)

Build first; the rest can then run at the same time.

- command: `volta run --node 26.3.1 pnpm -r build` / pass: exit 0 / on_fail: fix_and_rerun
- command: `volta run --node 26.3.1 pnpm -r typecheck` / pass: exit 0 / on_fail: fix_and_rerun
- command: `volta run --node 26.3.1 pnpm coverage` / pass: exit 0, and new files under `packages/language/src` and
  `packages/vscode/src/language` at 90% or more for lines, branches and functions / on_fail: fix_and_rerun
- command: `lizard packages/language/src packages/language/scripts packages/vscode/src/language -C 10 -T nloc=30 -a 5 -w`
  / pass: no warnings / on_fail: fix_and_rerun
- from batch 3: `volta run --node 26.3.1 pnpm --filter dot-vscode test:vscode` / pass: exit 0 / on_fail: fix_and_rerun
- from batch 4: `cd packages/jetbrains && ./gradlew check buildPlugin verifyPluginStructure verifyPlugin koverVerify`
  / pass: exit 0, both IDEs Compatible / on_fail: fix_and_rerun
- from batch 4: `cd packages/jetbrains && lizard src/main src/web scripts esbuild.config.mjs smoke/src/main -C 10 -T nloc=30 -a 5 -w`
  / pass: no warnings / on_fail: fix_and_rerun
- from batch 4: `cd packages/jetbrains && ./gradlew smokeTest` / pass: exit 0 / on_fail: fix_and_rerun
- command: `git diff --name-only <previous batch's last commit>...HEAD` / pass: only the batch's write-sets and
  `plans/dot-language/` / on_fail: stop

Timing tests in `packages/explorer` fail at high load. Check `uptime` and rerun before calling it a regression.
No linter. The complexity hook applies to TypeScript and Kotlin: 500-line files, 30-line functions, CCN 10, 5
parameters. Tests first for anything with logic. Kotlin: keep logic in plain functions and classes that tests can
call without an IDE; the classes that touch the platform stay thin. Before using an IntelliJ or VS Code API, fetch
its current documentation page; the task files name the pages.

## Stop and ask Scott

1. A file outside the task's write-set must change, including any source in `core`, `explorer`, `markdown-it`,
   `react` or the site plugins. Never edit dot-engine.
2. A dependency is needed beyond `@knowvah/dot-engine` as a dev dependency of `packages/language`: any runtime
   dependency in either editor, any build plugin (Grammar-Kit, JFlex), or a JSON library the IntelliJ platform does
   not already ship. Also: a bundled licence is missing or unexpected.
3. An approved decision, operational answer or contract turns out to be wrong.
4. The parser and dot-engine disagree and the cause is not in the new parser: it reports an error on text the engine
   accepts, or flags a valid sample. Do not weaken the agreement test.
5. The catalogue cannot carry the table: a field the generator reads is missing, or more than five entries look
   wrong. Never patch the generated table by hand.
6. A feature cannot be made to pass the shared fixtures in one editor. Do not drop it, and do not loosen a fixture
   for one editor.
7. Anything that shipped in dot-vscode 1.9.0 or dot-jetbrains 1.0.0 would behave differently, other than the
   JetBrains colours: the preview, the explorer, the `engine:` warning, Markdown preview, settings.
8. The plugin verifier reports a compatibility or internal-API problem that cannot be fixed without losing a feature.
9. A coverage floor would have to be lowered (the root thresholds, Kover 90%).
10. The 500,000-byte file misses the 150 ms target on a quiet machine after one round of profiling. Report the
    numbers; keep the target.
11. The same check fails after two fixes. State the cause, or what is ruled out.
12. Signing a commit fails. Never change a signing setting.
13. Anything needing a merge, a tag, a release, a publish, a secret, a GitHub environment, a marketplace or `sudo`.

## Push forward, and log it

- Names of tokens, tree nodes, classes and files inside the write-sets; the wording of messages (written once, in
  `messages.json`); extra fixture cases; test details.
- Splitting a file or function for the complexity limits, inside the task's folder.
- How `packages/language` is built and consumed: follow `packages/markdown-it`.
- Which JSON reader the Kotlin side uses, among those the platform ships.
- Which extension point or base class to use where the current IntelliJ or VS Code documentation differs from the
  task text. Fetch the documentation and journal the page.
- Which theme colour each token maps to in JetBrains.
- Parser recovery details, as long as the fixtures and the agreement test pass.
- The Graphviz tag for the colour files: the newest whose names match the catalogue's.
- Up to five catalogue entries that look wrong: leave the table as generated, journal each and list them for Scott
  in the batch issue.
- A deprecated call whose replacement is missing in 2026.2 stays; journal it and tell Scott (T29). (None is
  left: see "Result".)
- The asserted speed bound (looser than the target), and waiting for a quiet machine before a timing check.
- Minor and patch versions of dependencies already in the repo.

## Result

Written 2026-12-29, when the last batch passed its gates.

**Tasks:** 29 of 29 done, in six batches, on `work/dot-language`. One commit per task (T29's is named
`fix(T29)`), nine more for tasks already committed (`fix(T1)`, `fix(T2)` twice, `fix(T8)` twice, `test(T26)`,
and three on 2026-12-30, after the pull requests were opened: a second `fix(T29)`, when Scott asked about the
last deprecated call, `fix(T21)`, for the check that failed on pull request #145, and `fix(T7)`, for the
unused constant the code quality review found in all four), and one `docs(plan)` commit for the brief and
for the gates of batches 2 to 6.

**Decisions:** 143 rows in [decision-journal.md](decision-journal.md). Nineteen are marked "For Scott":
eighteen are listed in the batch issues, #134 (2), #135 (3), #137 (5), #138 (3), #139 (5), and one is in pull
request #145; the notes on #136 list its own.
The ones with the longest reach:

- The language id and file type name in JetBrains are `KnowvahDOT`, shown as "DOT" (#137). Settings are kept by
  this id, so it should not change after 1.1.0.
- The explorer's tab is opened with `OpenFileDescriptor.navigate`, which neither 2026.2 nor 2026.3 deprecates,
  and no longer with `FileEditorManager.openFile`. What 2026.3 names as the replacement, `requestOpenFile`,
  cannot be called by one build in both. The build now fails on a deprecated call (#137).
- The colour page uses the older extension point, because 2026.2 does not have the new one (#137).
- The five inspections run while the IDE indexes. Their quick fix and the colour swatches do not: the IDE
  holds both back until the indexing ends, in 2026.2 and in 2026.3 (#145).
- Completion opens by itself after `=`, `[`, `,`, `:`, `->` and `--` in both editors (#138).
- A list of colours gets no swatch in JetBrains (#138).
- Find Usages and Rename in JetBrains use a reference search and a target-element evaluator of the plugin's
  own; the evaluator's base class is public but documented as subject to change (#139).

**Gates, on the last commit:** all pass.

| Gate | Result |
|---|---|
| `pnpm -r build`, `pnpm -r typecheck` | exit 0 |
| `pnpm coverage` | exit 0 on the second run: 135 files, 2,584 tests; lines 96.57%, branches 96.57%, functions 95.02%; the 28 new TypeScript files at 100% |
| `lizard`, TypeScript and JetBrains | no warnings |
| `test:vscode` | 27 checks passing in VS Code 1.150.0 and 1.151.1 |
| `./gradlew check buildPlugin verifyPluginStructure verifyPlugin koverVerify` | exit 0: 573 Kotlin tests in 69 classes; Kover 98.84% of lines, 92.02% of branches; 2026.2 and 2026.3 Compatible, no deprecated call in either |
| `./gradlew smokeTest` | 9 checks pass in a real IDE, no warning logged. On the last commit, 8 of 9 on this machine: its screen was locked, and the IDE opens no completion list in a window that is not active. On the CI runner of pull request #145 all nine pass |
| Kotlin tests without a display | 573 pass |
| Files changed per batch | only the write-sets, `plans/dot-language/`, and the journaled fix commits |

The first coverage run of batch 6 failed two timing tests of `packages/explorer` at a load average of 148 and
passed when the machine was quieter, as the gates section foresees.

**Speed:** the generated 500,000-byte graph takes 34 ms in TypeScript and 93 ms in Kotlin (best of ten; 133 ms
on the first run of that virtual machine). Target 150 ms.

**Pull requests:** #142, #143, #144 and #145, opened 2026-12-30 by the script Scott ran, each one signed
commit on the one before. #145 has a second signed commit with the two JetBrains fixes of that day. The fix
for the unused constant goes onto each of the four branches as one more signed commit, since every branch
holds the file. `origin/main` is still the commit the work branch started from.

**Known issues and follow-ups:**

- Nobody looked at a window in either editor. The tests and the smoke runs ask the editor what it shows.
- The differences between the two editors are in [parity.md](parity.md): colour lists, the Rename dialog's
  trimming, the size limits (2,500,000 and 2,560,000 bytes), what Find Usages lists, wording and level names.
- An IDE that reports the language `nb` gets the English documentation, since the list has `no`.
- dot-vscode 1.10.0 and dot-jetbrains 1.1.0 are to be published only after the fourth pull request has merged:
  it changes what 1.10.0 says and does (23 documentation languages, one outline fix).
- The Marketplace tags Code Editing, Completion and Inspection are added on the Marketplace after publishing.
- `pnpm coverage` prints "Failed to parse" for the Kotlin and resource files of `packages/jetbrains/src`,
  which the include pattern of the root config matches. Harmless; the config is outside this mission.
- Follow-up briefs: translating both plugins (#141), the features another DOT plugin has that these lack, and
  the documentation site (epic #113).
