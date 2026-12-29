# Pages and messages

The contract between Kotlin and the TypeScript pages. T2 writes the types (`src/web/protocol.ts`); T9, T10, T16, T18
and T19 use them. Change it here first if a task has to change it, and journal the change.

## Origin and routes

All pages come from one fixed origin, answered by `PageServer` (T10) through a JCEF request handler. Nothing reaches
the network. Use `https://dot-jetbrains.invalid`. The trial used a single-label host (`https://dotspike`); if the
`.invalid` name does not load, use `https://dot-jetbrains` and journal it.

| Route | Answer | Policy header |
|---|---|---|
| `/preview.html` | The preview page, made with a fresh nonce | `default-src 'none'; script-src 'nonce-N'; worker-src blob:; img-src data:; style-src-elem 'nonce-N'; style-src-attr 'unsafe-inline'; connect-src 'self'` |
| `/explorer.html` | The explorer page, made with a fresh nonce | `default-src 'none'; script-src 'nonce-N'; worker-src blob:; img-src blob:; style-src 'nonce-N'; connect-src 'self'` |
| `/web/preview.js`, `/web/explorer.js` | Classpath resources | none |
| `/source?id=N` | Preview only: the text for render N, `text/plain; charset=utf-8` | none |
| `/file?v=N` | Explorer only: the bytes of version N, `application/octet-stream` | none |
| anything else | No answer | |

`style-src-attr 'unsafe-inline'` is in the preview only, because Graphviz SVG can carry `style` attributes; VS Code's
preview allows inline styles too (`packages/vscode/src/preview.ts:126-141`). It is written as two directives because a
nonce in plain `style-src` makes browsers ignore `'unsafe-inline'`. Scripts never get it. The handler also refuses every navigation away from the origin.

Workers are built as text and started from a `blob:` URL, as in VS Code (`packages/vscode/src/webview/main.ts`).

## Host link (both pages)

- Page to Kotlin: `window.dotHost(text)`, a function Kotlin injects with `JBCefJSQuery` when the page has loaded. Then
  Kotlin calls `window.dotHostReady()`. `host.ts` queues `post()` calls until then.
- Kotlin to page: `window.dotReceive(message)`, called with a JSON literal through `executeJavaScript`.
- Strings only. Text and bytes go through the routes above, never through a message.

## Preview page

| Direction | Message | Meaning |
|---|---|---|
| to page | `{type:'render', id, engine, useCurrentColor, timeoutMs}` | Fetch `/source?id=<id>` and draw it. Ends an older render |
| to page | `{type:'theme', colors:{foreground, background, error, errorBackground, errorBorder, fontFamily}}` | The IDE's colours, as CSS values |
| from page | `{type:'ready'}` | Listening |
| from page | `{type:'rendered', id, ok, timedOut}` | Render `id` is on screen. `timedOut` leads to the explorer offer |

## Explorer page

| Direction | Message | Meaning |
|---|---|---|
| to page | `{type:'open', version, engine, controlsCorner?, layoutProblem?}` | Fetch `/file?v=<version>` and show it. `engine` is used if a layout is needed. With `layoutProblem`, a request for a layout fails at once with that text |
| to page | `{type:'changed'}` | The document no longer matches what is shown |
| to page | `{type:'theme', colors}` | As the preview's. For the bar; the viewer always draws on white (added in T16) |
| from page | `{type:'ready'}` | Listening. Comes again if the page is loaded again |
| from page | `{type:'reload'}` | The user pressed Reload |
| from page | `{type:'received', byteLength}` | The bytes arrived; parsing starts |
| from page | `{type:'result', result}` | `{status:'ready', nodes, edges}`, `{status:'needs-layout', nodes, positioned}`, `{status:'cancelled'}` or `{status:'error', line?, column?}`. Never the error's text |
| from page | `{type:'layout', state:'started'\|'done'\|'failed'\|'cancelled', engine, ms?, problem?}` | `problem` is `out of time`, `stopped unexpectedly` or `failed` |
| from page | `{type:'controls-moved', corner}` | Where the user put the controls |
| from page | `{type:'failed', message}` | A failure after opening, such as a lost WebGL context |
| from page | `{type:'violation', directive, blocked}` | The page's own policy blocked something |

For a layout the page fetches `/file?v=<version>` again, so it keeps no second copy of a large file. Kotlin keeps the
bytes of the newest version only.

Out of memory has no message: the page's process ends, and Kotlin sees `onRenderProcessTerminated`.

## Markdown preview

The Markdown plugin loads `web/markdown.js` and `web/dot-markdown.css` through its own resource provider, under its
own policy. Settings reach the script as `window.dotMarkdownSettings = {defaultEngine, useCurrentColor}` from a small
generated script loaded before it, and as a `dot.settings` message on the preview's pipe
(`window.__IntelliJTools.messagePipe`) when they change and a pipe exists.
