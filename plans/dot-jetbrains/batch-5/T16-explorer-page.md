# T16: Explorer page

## Task
The page inside the explorer tab: the viewer from `@knowvah/dot-explorer`, fed over `fetch`, with layouts in a worker
of its own.

## Writes
`packages/jetbrains/src/web/explorer/{page.ts,main.ts,layouts.ts,layout-worker.ts,layout-request.ts}` and tests,
`packages/jetbrains/esbuild.config.mjs`

## Reads
[protocol.md](../protocol.md) "Explorer page", `packages/vscode/src/webview/{page.ts,main.ts}`,
`packages/vscode/src/{explorer-layout.ts,layout-request.ts,layout-service.ts,layout-process.ts}`,
`packages/vscode/esbuild.config.mjs` (how the explorer's worker is bundled as text), [spike/js/](../spike/js/) (a
working page, layout worker and build), [parity.md](../parity.md) rows 17-19 and "Wording to keep"

## Interface and notes
- `page.ts`: VS Code's `startPage`, with the host link in place of `acquireVsCodeApi` and `fetchBytes('/file?v=N')` in
  place of bytes in the message. Keep its bars ("File changed" with Reload, "Layout cancelled") and its error
  handling. Parts are passed in, so jsdom tests need no browser.
- `layout-request.ts`: the worker's pure core, like VS Code's `layOut({source, engine})`: dot-engine's `parse` and
  `render` to `xdot` or what VS Code uses; read it, do not guess. Import dot-engine only from its main entry.
- `layouts.ts`: what `layout-service.ts` is in VS Code, but with a blob worker: one layout at a time, a 2-hour timer,
  `cancel()` ends the worker, the three failure messages from parity.md. Timers and `createWorker` are passed in.
- Out of memory cannot be caught in the page: the page's process ends and Kotlin sees it (T19). So the page posts
  `layout{state:'started', engine}` before the worker starts, and Kotlin keeps that.
- If `open` carries `layoutProblem`, show it when the viewer asks for a layout and start no worker.
- `result` carries counts or a line and column, never text. `violation` comes from a `securitypolicyviolation`
  listener.
- esbuild: the explorer's worker and the layout worker are built first and defined into `explorer.js` as text; the
  node built-ins are stubbed as in T3.

## Acceptance criteria (write these tests first)
- Given a file with positions, when `open` arrives, then the page fetches `/file?v=N`, posts `received` with the byte
  length, shows the graph and posts `result` as ready with the counts.
- Given a file without positions, when opened, then the worker lays it out with `engine`, `layout` goes `started` then
  `done` with the time, and the graph shows.
- Given Cancel during a layout, when pressed, then the worker is ended, the bar says "Layout cancelled" and `layout`
  is `cancelled`.
- Given 2 hours pass, when the timer fires, then the worker is ended and the out-of-time message from parity.md shows.
- Given `layoutProblem` on `open`, when the viewer asks for a layout, then that message shows and no worker starts.
- Given `changed`, when it arrives, then the bar says "File changed" with Reload, which posts `reload`.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T16): ...`.

**Observability:** The page posts facts (sizes, counts, times, engine names). Never graph text.
**Rollback:** Reversible. Revert the commit.
