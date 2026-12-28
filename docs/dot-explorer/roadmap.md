# Roadmap

Each milestone ends in something you can open and try. A milestone passes only
when every check passes.

| | Milestone | Repo | Files without positions |
|---|---|---|---|
| M0 | Spike: choose the renderer, prove VS Code works | none (throwaway) | Not handled |
| M1 | Read API | dot-engine | — |
| M2 | Viewer package and test page | dot-plugins | Message |
| M3 | VS Code explorer | dot-plugins | Message |
| M4 | Search, selection and details | dot-plugins | Message |
| M4b | The explorer on websites | dot-plugins | Message |
| M5 | Layout for files without positions | dot-plugins | **Supported** |
| M6 | Topological fisheye (version 2) | both | Supported |
| Later | JetBrains | not decided | |

**Version 1 is M1 to M5.**

VS Code was M5 in the original plan. It moves up to M3 because it is the current
focus, and because it puts the viewer in front of real users, and exposes webview
problems, two milestones sooner.

## M0: spike

**Try it:** open a page, and a throwaway VS Code extension, that draw both test
graphs with each renderer.

**Result:** done on 2026-12-12 with one check not run. We chose deck.gl; see the
[findings](m0-findings.md).

Checks:

- [x] Each candidate in [design.md](design.md#3-renderer) has a measured frame
      rate, time to first view and memory use on both graphs.
      [Passed](m0-findings.md#browser-results).
- [x] At least one candidate reaches 60 fps on `4elt.gv` and 30 fps on
      `world.gv`. [Passed](m0-findings.md#browser-results): all four did.
- [x] The chosen one runs in a VS Code webview under the policy in
      [design.md](design.md#vs-code-webview), with parsing in a `blob:` worker.
      [Passed](m0-findings.md#vs-code-results), in trial runs.
- [x] `world.gv` opens in that webview without a crash, with peak memory recorded.
      [Passed](m0-findings.md#vs-code-results): 2.7 GB for all of VS Code.
- [ ] The same test is repeated in one remote session, with the time to send the
      file recorded. [**Not run**](m0-findings.md#remote-sessions): moved to M3.
- [x] Losing the WebGL context is simulated, and the view recovers.
      [Passed](m0-findings.md#what-this-means-for-later-milestones), with a fix in
      our code.
- [x] [Findings](m0-findings.md) are written up and decision 3 is closed.

**If it fails:** if no candidate reaches the `world.gv` target, we choose between a
lower target and drawing fewer edges when zoomed out. If the webview runs out of
memory, parsing moves to the extension host.

## M1: read API

**Try it:** run a short script that reads every node, edge, attribute and position
from both graphs.

**Result:** done on 2026-12-13, in [dot-engine #381](https://github.com/knowvah/dot-engine/pull/381).

Checks:

- [x] The ADR is accepted.
      [ADR-0007](https://github.com/knowvah/dot-engine/blob/main/docs/adr/0007-read-graph-api.md).
- [x] Inherited `node [...]` and `edge [...]` defaults match Graphviz, including
      defaults declared after a node and inside a subgraph.
      [Compared with C output](https://github.com/knowvah/dot-engine/tree/main/test/read-graph) in CI.
- [x] Doubling the size of a generated graph roughly doubles the read time.
      [Growth test](https://github.com/knowvah/dot-engine/blob/main/test/read-graph/growth.test.ts) in CI.
- [x] No existing export changes, and all of dot-engine's own gates pass. The
      maintainer waived the corpus sweep, because no parser, layout or rendering
      code changed.
- [x] Released as a minor version: 2.14.0.

## M2: viewer package and test page

**Try it:** open a local page, drop in either test graph, then pan and zoom.

Checks:

- [x] First view and frame rate meet the [targets](design.md#targets).
      [Benchmark](../../packages/explorer/bench/results/m2.md).
- [x] Labels appear when zoomed in and do not overlap.
      [Browser](../../packages/explorer/test/browser/behaviour.test.ts) and [placement](../../packages/explorer/test/labels.test.ts)
      tests.
- [x] Opening a file can be cancelled, and the page responds throughout.
      [Browser test](../../packages/explorer/test/browser/behaviour.test.ts).
- [x] A file without positions gets a message that says so.
      [Screenshot](../../packages/explorer/test/browser/baselines/no-positions.png).
- [x] A syntax error shows its line and column.
      [Browser test](../../packages/explorer/test/browser/behaviour.test.ts).
- [x] Opening and closing a graph 20 times does not steadily grow memory or leave
      workers running. [Memory test](../../packages/explorer/test/browser/memory.test.ts).

## M3: VS Code explorer

**Try it:** install a `.vsix`, open `4elt.gv` and accept the offer to open it in
the explorer.

Checks:

- [x] The command, the size-based offer and the offer after a timeout all work,
      and the offer appears once per file per session.
      [Tests in VS Code](../../packages/vscode/test/vscode/suite.ts).
- [x] The SVG preview's settings and policy are unchanged.
      [Tests in VS Code](../../packages/vscode/test/vscode/suite.ts) check that its scripts are off and its policy.
- [x] No policy violations appear in the webview console.
      [Tests in VS Code](../../packages/vscode/test/vscode/suite.ts): any violation fails the run.
- [x] Both graphs meet the targets in VS Code, locally and in one remote session,
      with the time to send the file recorded. M0 did not finish these runs.
      [Local](../../packages/vscode/bench/results/m3.md) and
      [remote](../../packages/vscode/bench/results/m3-remote.md). The remote session
      was a Dev Container on the same machine, so real network speed is untested.
- [x] Editing the file shows "File changed" and does not re-parse until asked.
      [Tests in VS Code](../../packages/vscode/test/vscode/suite.ts).
- [x] License notices ship in the `.vsix`. The
      [build](../../packages/vscode/build/notices.ts) writes them and fails if one is
      missing.

## M4: search, selection and details

**Try it:** in `world.gv`, search for a host name, jump to a result and read its
attributes.

Checks:

- [x] Search by name and by attribute value returns within 100 ms on both graphs.
      Measured in [Chrome](../../packages/explorer/bench/results/m2.md) and
      [VS Code](../../packages/vscode/bench/results/m3.md).
- [x] A simple filter such as `HOST=verizon` limits the search to one attribute.
      [Tests](../../packages/explorer/test/search.test.ts).
- [x] Clicking selects the nearest node or edge within 100 ms.
      [Tests](../../packages/explorer/test/pick.test.ts), and the same two benchmarks.
- [x] A label or attribute containing HTML or a script is shown as plain text.
      [Browser test](../../packages/explorer/test/browser/search.test.ts).
- [x] Search, results and details work with the keyboard alone.
      [Browser test](../../packages/explorer/test/browser/search.test.ts). Only nodes: an
      edge can be selected only by clicking it.

**Version 1 for files that have positions is complete here.**

## M4b: the explorer on websites

Added on 2026-12-22, so that the web plugins' users get the explorer too.

**Try it:** follow [websites.md](websites.md) for your site, and open the page.

Checks:

- [x] The worker loads in webpack, Vite and esbuild, and the package holds no
      dot-engine code. [Tests](../../packages/explorer/test/browser/sites.test.ts).
- [x] Nothing is downloaded until the explorer is about to scroll into view.
      [Tests](../../packages/explorer/test/browser/element.test.ts), as for the next two.
- [x] It works under a strict content policy, and several fit on one page.
- [x] The author's own content shows until the graph is ready, or if it fails.
- [x] The wheel and touch scroll the page until the reader clicks the graph.
      [Tests](../../packages/explorer/test/browser/activation.test.ts).
- [x] Moving to another page ends the worker.
- [x] VS Code behaves as before.

## M5: layout for files without positions

Changed on 2026-12-23: the explorer uses the preview's engine instead of only `sfdp`, and
starts at once instead of asking first.

**Try it:** open `arrows.gv` from the Graphviz source with **DOT: Open in Explorer**. Pick
another engine from the title bar. Then open a large file, and cancel its layout.

Checks:

- [x] Any DOT file opens, with the engine the preview would use.
      [VS Code tests](../../packages/vscode/test/vscode/suite.ts), as for the next two.
- [x] Elapsed time is shown, and cancelling ends the layout within 1 s.
- [x] Closing the panel ends the layout.
- [x] Layout times are recorded for several sizes, in
      [design.md](design.md#files-without-positions).
- [x] Running out of memory, and the 2-hour limit, show a message and do not crash VS Code.
      [Tests](../../packages/vscode/src/layout-service.test.ts), and once by hand with a
      graph of 3 million nodes in VS Code's runtime.

**Version 1 is complete here.**

## M5b: the real drawing

Added on 2026-12-23, because the explorer should look like the preview.

**Try it:** open `arrows.gv` from the Graphviz source in the preview and in the explorer.
Then open a large file, hold an arrow key, and drag the on-screen controls to another corner.

Checks:

- [x] All 61 of Graphviz's sample files look as in the preview, apart from images in other files.
      [Test](../../packages/explorer/test/browser/preview.test.ts).
- [x] Moving stays at 60 fps in both large graphs.
- [x] Keys glide, and stop when let go.
      [Test](../../packages/explorer/test/browser/controls.test.ts), as for the next one.
- [x] The on-screen controls work with the mouse and the keyboard, and never cover a panel.
- [x] VS Code remembers their corner.
      [VS Code tests](../../packages/vscode/test/vscode/suite.ts).
- [x] Clusters and the background are drawn. This needed an addition to dot-engine, 2.15.0.
      [Test](../../packages/explorer/test/backdrop.test.ts).

## M6: topological fisheye

**Try it:** open `4elt.gv`, press `F` and click a node. Detail stays around it, distant
nodes merge, and choosing another node animates the change.

Targets, agreed on 2026-12-23:

| | `4elt.gv` | `world.gv` |
|---|---|---|
| Preparing, once per file, on first use | 1 s | 3 s |
| New focus, before it starts moving | 50 ms | 100 ms |
| Animation | 60 fps | 60 fps |

Checks:

- [x] Hierarchy, active nodes and positions match the C output; see
      [testing.md](testing.md#comparing-the-fisheye-with-c). dot-engine's own tests check it.
- [x] A faster triangulation gives the same edges as the current one on graphs
      small enough to run both. dot-engine's own tests check this too.
- [x] Targets for preparation time and focus changes are set before work starts,
      then met on both graphs; see below.
- [x] The fisheye ships from `@knowvah/dot-engine/topfish`, since 2.16.0. The explorer
      prepares it only when Focus is first used.

Measured on 2026-12-23 on an Apple M2 Max, with eight nodes spread over each file.
The first two rows are the worker's own time in Node, and the last is Chrome:

| | `4elt.gv` | `world.gv` |
|---|---|---|
| Preparing | 0.14 s | 0.58 s |
| New focus, slowest | 25 ms | 62 ms |
| Animation | 60 fps | 60 fps |

## Later: JetBrains

Deferred on 2026-12-12. No JetBrains DOT plugin exists, so this starts with a
minimal new one, using the PlantUML plugin's split editor as the pattern. Nothing
in M0 to M6 depends on it. Keeping IDE code out of the viewer is what makes it
possible later. WebGL2, workers and memory limits in its embedded browser are
untested and should be checked first.

## Needed from the maintainer

| When | What |
|---|---|
| Before M0 | Approve these documents |
| M1 | Accept the ADR; merge and release dot-engine |
| M2 | Set up npm trusted publishing for `@knowvah/dot-explorer` |
| M3 | Confirm the license notice wording; publish the extension |
| M6 | Agree the fisheye's speed targets |
