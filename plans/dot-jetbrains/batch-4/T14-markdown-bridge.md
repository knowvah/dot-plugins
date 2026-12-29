# T14: Markdown bridge

## Task
The script that runs inside the IDE's Markdown preview: it finds DOT code blocks and replaces each with its drawing.

## Writes
`packages/jetbrains/src/web/markdown/{bridge.ts,main.ts,fence-info.ts,dot-markdown.css}` and tests,
`packages/jetbrains/esbuild.config.mjs`

## Reads
`packages/vscode/src/markdown.ts`, `packages/markdown-it/src/index.ts`, `packages/vscode/media/dot-preview.css`,
`~/git/knowvah/plantuml-plugins/packages/jetbrains` (`src/main/resources/plantuml/bridge.js`: how it waits for and
follows the preview's content), [protocol.md](../protocol.md) "Markdown preview", [parity.md](../parity.md) row 12

## Interface and notes
- The IDE writes a fence as `<pre><code class="language-<info words joined by ->">`. `fence-info.ts` turns the class
  back into what `parseFenceInfo` (from `@knowvah/dot-core`) takes. `no-render` holds a hyphen itself: handle it
  before splitting. Accept the same language names as `packages/markdown-it` does; read them there, do not list them
  from memory.
- `bridge.ts`: `startBridge(parts)` with the document, `renderDotSvg` and the settings source passed in. It renders
  each matching block once (mark it), keeps the source text on the new node, and watches the body with a
  `MutationObserver` because the preview replaces its content on every edit.
- Output markup and error markup: the same classes as VS Code's Markdown output (`.dot-diagram`,
  `.dot-diagram-error`); read `markdown.ts` and the markdown-it package for the exact shape. Error text goes in with
  `textContent`.
- Settings: `window.dotMarkdownSettings` at start, then pipe messages `dot.settings` (T15 sends them). On new
  settings, draw every block again from its kept source.
- `dot-markdown.css`: a copy of `packages/vscode/media/dot-preview.css` with the `--vscode-*` variables replaced by
  ones the IDE's preview has, or plain fallbacks. esbuild copies it to `build/generated/web/web/`.
- Renders on the preview's main thread, as VS Code does. No worker here.

## Acceptance criteria (write these tests first)
- Given `<code class="language-dot">`, when the bridge runs, then the `<pre>` is replaced by `.dot-diagram` holding an
  SVG drawn by the default engine.
- Given class `language-dot-engine=neato`, when it runs, then `neato` is used; given `language-dot-no-render`, then
  the block is left as code.
- Given invalid DOT, when it runs, then a `.dot-diagram-error` box shows the message.
- Given the preview replaces its content, when new fences appear, then they are rendered too; given new settings, then
  every diagram is drawn again.
- Given a `language-python` block, when it runs, then it is untouched.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T14): ...`.

**Observability:** Never log fence contents.
**Rollback:** Reversible. Revert the commit.
