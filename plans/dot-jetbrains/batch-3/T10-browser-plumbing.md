# T10: Browser plumbing

## Task
The Kotlin side of every page: answer the fixed origin, carry messages, and wrap a JCEF browser so the editors stay
thin.

## Writes
`packages/jetbrains/src/main/kotlin/com/knowvah/dot/web/{PageServer.kt,HostLink.kt,DotBrowser.kt}`, tests

## Reads
[protocol.md](../protocol.md), [spike/src/main/kotlin/spike/Spike.kt](../spike/src/main/kotlin/spike/Spike.kt) (a
working request handler, console handler, crash handler and `JBCefJSQuery`), `packages/vscode/src/explorer-page.ts`,
`~/git/knowvah/plantuml-plugins/packages/jetbrains` (`PlantUmlPreviewPanel.kt`, for the no-JCEF label and the JS
string escaping)

## Interface and notes
- `PageServer`: pure and testable. `answer(path, query): Answer?` with bytes, a content type and optional headers.
  Knows `/preview.html`, `/explorer.html` (HTML made per call with a new random nonce, 16 bytes, base64; the policy
  from protocol.md as a header) and `/web/*` from the classpath; callers add routes (`/source`, `/file`). The HTML
  holds no file content.
- `HostLink`: page to Kotlin through `JBCefJSQuery` (create it right after the browser, before loading), defining
  `window.dotHost` on load end and then calling `window.dotHostReady()`; Kotlin to page with
  `window.dotReceive(<JSON>)`. JSON with the platform's bundled Gson; escape `<`, U+2028 and U+2029 so the call always
  parses. Incoming text is parsed and checked (`type` must be known), since it comes from a page.
- `DotBrowser(page, routes, onMessage, onCrash)`: makes the `JBCefBrowser`, adds the request handler (only the origin;
  every other request and every navigation away is refused), reports `onRenderProcessTerminated`, exposes
  `send(message)`, `reload()`, `component`; `Disposable`. If `JBCefApp.isSupported()` is false, `component` is a
  label: "The DOT preview and explorer need the IDE's embedded browser (JCEF), which this IDE runs without. Editing is
  unaffected."
- 2026.3 always renders off screen; do not ask for a windowed browser.
- Console messages from the pages: log warnings and errors at debug level only, since they may quote a graph.

## Acceptance criteria (write these tests first)
- Given `/explorer.html`, when answered, then the policy header is exactly protocol.md's, and the `<script>` and
  `<style>` tags carry the same nonce as the header.
- Given `/preview.html`, when answered twice, then the nonces differ and the policy is exactly protocol.md's.
- Given a path outside the known ones, or `/web/../META-INF/plugin.xml`, when asked, then there is no answer.
- Given text with `</script>`, quotes, a backslash and U+2028, when made into a `dotReceive` call, then the call
  parses and gives the same text back (test by evaluating it).
- Given a message from a page with an unknown `type` or broken JSON, when received, then it is dropped and counted,
  and the handler is not called.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T10): ...`.

**Observability:** One info line when a page's process ends (page name and status). Never file contents.
**Rollback:** Reversible. Revert the commit.
