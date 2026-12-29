# T9: Preview page

## Task
The page inside the preview: it fetches the text, renders it in a worker that can be ended, and shows the SVG or the
error.

## Writes
`packages/jetbrains/src/web/preview/{page.ts,main.ts,render-worker.ts,render-request.ts}` and tests,
`packages/jetbrains/esbuild.config.mjs`

## Reads
[protocol.md](../protocol.md), `packages/vscode/src/{render-service.ts,render-request.ts,preview.ts}`,
`packages/vscode/src/webview/{page.ts,main.ts}` (how parts are passed in for tests), [parity.md](../parity.md) rows
3-5

## Interface and notes
- `render-request.ts`: the worker's pure core, like VS Code's: `renderDotSvg(dot, engine,
  resolveConfig({useCurrentColor}))` from `@knowvah/dot-core`, answering `{svg}` or `{error: {friendlyMessage,
  location}}`.
- `page.ts`: `startPage(parts)` with the DOM nodes, `post`, `fetchText`, `createWorker` and timers passed in, so jsdom
  tests can replace them. On `render`: end the running worker, fetch `/source?id=`, start a new worker, start the
  timer. Show a result only if its id is the newest.
- Error text as in `render-service.ts:74-79`: the friendly message plus ` (line L, column C)`, or "Failed to render
  graph."; timeout: "Render timed out after N ms.". Errors go in `<div class="error" role="alert">`, set with
  `textContent`.
- The SVG is set as markup. That is safe only because of the page's policy (T10); do not add any `eval`, inline
  handler or `javascript:` use.
- `theme` sets CSS variables on `:root`. Styles as VS Code's `STYLE` in `preview.ts`, with those variables in place of
  `--vscode-*`.
- `main.ts` only connects the real parts (blob worker from `WORKER_CODE`, `host.ts`), like VS Code's
  `webview/main.ts`; it also posts policy violations to the console.
- esbuild: build the worker first as text, define it into `preview.js`.

## Acceptance criteria (write these tests first)
- Given a valid graph, when `render` arrives, then the page shows the SVG and posts `rendered` with `ok: true,
  timedOut: false`.
- Given a syntax error, when rendered, then the alert box shows the engine's message with line and column, and `ok` is
  false.
- Given a worker that never answers, when `timeoutMs` passes, then the worker is ended, the box says "Render timed out
  after N ms." and `timedOut` is true.
- Given render 2 arrives while render 1 runs, when both are done, then worker 1 was ended and only render 2 is shown
  and reported.
- Given a `theme` message, when handled, then the CSS variables change and nothing is rendered again.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T9): ...`.

**Observability:** The page never logs the graph. Policy violations go to the console, which Kotlin may log (T10)
without file contents.
**Rollback:** Reversible. Revert the commit.
