# Parity with dot-vscode 1.9.0

The definition of done. Each row is a VS Code feature, where its code is, and its JetBrains form. When a row and the
VS Code code disagree, the code wins: read the file. Paths are under `packages/vscode/`.

| # | VS Code feature | Code | JetBrains form | Task |
|---|---|---|---|---|
| 1 | Language `dot` for `.dot`, `.gv`; grammar; `//` and `/* */`; brackets, auto-closing and surrounding pairs | `package.json` contributes, `syntaxes/dot.tmLanguage.json`, `language-configuration.json` | TextMate bundle built from the same two files | T3, T8 |
| 2 | Open Preview to the Side, Ctrl/Cmd+K V | `src/extension.ts`, `src/preview-manager.ts` | Split editor; no shortcut (the split editor has its own layout toggle) | T11 |
| 3 | Preview draws SVG; error text with `(line L, column C)`; "Failed to render graph." fallback | `src/preview.ts`, `src/render-service.ts:74-79` | Same text in the preview page | T9 |
| 4 | Render in a worker that is ended at the timeout: "Render timed out after N ms." | `src/render-service.ts` | Blob worker ended by the page | T9 |
| 5 | 200 ms debounce; a stale render is dropped | `src/preview-manager.ts:24,123-140,169-179` | Same numbers | T9, T11 |
| 6 | Panel title `Preview name (engine)`, engine left out for `dot` | `src/preview-manager.ts:86-89` | Toolbar text `Engine: name`, always shown | T12 |
| 7 | No scripts from the graph can run; images only from `data:` | `src/preview.ts:126-141` | Content policy with a nonce; navigation blocked | T10 |
| 8 | Engine order: remembered choice, then `// engine: x` or `# engine = x` in leading line comments, then the setting | `src/preview.ts:34-113` | Port in Kotlin | T5, T7 |
| 9 | Select Layout Engine: 11 engines, current one marked "current"; a pick equal to the base engine clears the memory; preview redrawn; explorer laid out again | `src/preview-manager.ts:186-209`, `src/extension.ts:28-40` | Popup list | T12, T20 |
| 10 | Warning on the directive when the remembered choice overrides it; quick fix "Clear remembered engine override" | `src/preview-manager.ts:225-270` | Annotator and intention | T13 |
| 11 | Settings `defaultEngine` (dot), `renderTimeoutSeconds` (60, at least 1), `useCurrentColor` (false), read at each render | `package.json`, `src/preview-manager.ts:34-56` | Settings > Tools > DOT | T6, T11 |
| 12 | Markdown: ` ```dot ` as inline SVG; `engine=`, `no-render`; default engine and colour settings; error panel; `.dot-diagram` styles | `src/markdown.ts`, `media/dot-preview.css`, `packages/markdown-it/src/index.ts` | Script in the Markdown preview's page | T14, T15 |
| 13 | Open in Explorer from the editor title, the preview title and the palette | `package.json` menus, `src/explorer-commands.ts` | Toolbar, context menu, Find Action | T20 |
| 14 | One explorer panel per file, title `Explore name (engine)`; kept alive when hidden | `src/explorer-panel.ts` | Editor tab on a light virtual file | T18, T19 |
| 15 | Explorer content policy | `src/explorer-page.ts:9-11` | Same, plus `connect-src 'self'` for the bytes | T10 |
| 16 | The document's current text, unsaved edits included, goes to the page | `src/explorer-panel.ts:81-98` | Served at `/file?v=N` | T18 |
| 17 | Layout for files without positions, with the preview's engine; elapsed time and Cancel (in the viewer) | `src/explorer-layout.ts`, `src/layout-request.ts`, `src/layout-service.ts` | Blob worker in the page | T16 |
| 18 | Layout limits: 2 hours; about 4 GB; messages below | `src/layout-service.ts:6-50`, `src/layout-process.ts:15-19` | 2-hour timer; the heap limit is the browser's (3,760 MB measured); a crash of the page's process is the out-of-memory case | T16, T19 |
| 19 | "File changed" bar with Reload; "Layout cancelled" | `src/webview/page.ts:68-99`, `src/explorer-panel.ts:150-154` | Same | T16, T19 |
| 20 | Engine change lays an open file out again, or says it keeps its own positions | `src/extension.ts:26-40`, `src/explorer-panel.ts:155-160` | Same | T19, T20 |
| 21 | Controls corner remembered for all files | `src/explorer-commands.ts:14,99-102` | IDE-wide setting | T19 |
| 22 | Offer the explorer once per file per session: file of 500,000 bytes or more; preview timed out; never after the user opened it | `src/explorer-offer.ts`, `src/explorer-commands.ts:15-17,108-118` | Notification with an Open in Explorer action | T17, T20 |
| 23 | "DOT Explorer" output channel; never file contents | `src/explorer-panel.ts:46-72,99-102` | IDE log, one category | T17, T18 |
| 24 | Third-party notices from what was bundled; build fails on an unexpected licence | `build/notices.ts`, `esbuild.config.mjs` | Same script, imported | T3 |
| 25 | 50 MB limit | `src/explorer-commands.ts:18,51-71` | Not applicable (a VS Code limit); larger files are read from disk | T18 |

## Wording to keep

Copy these exactly, changing only what is marked.

| Where | Text |
|---|---|
| Offer, large file | This graph is large, so its preview may be slow. The explorer is made for large graphs. |
| Offer, timeout | The preview ran out of time. The explorer is made for large graphs, and gives their layout up to 2 hours. |
| Offer button, action name | Open in Explorer |
| Own positions | This file has its own positions, so the explorer keeps them. The preview uses the engine you picked. |
| Conflict warning | This file declares engine "X", but a remembered selection "Y" is overriding it in the preview. Pick "X" with Select Layout Engine, or use the quick fix, to clear the override. *(VS Code says: via DOT: Select Layout Engine, or use the Quick Fix)* |
| Quick fix | Clear remembered engine override |
| Engine list | Title "Select Layout Engine"; hint "Layout engine for NAME"; the current engine is marked "current" |
| Render timeout | Render timed out after N ms. |
| Layout, out of memory | The ENGINE layout ran out of memory. Another engine may manage it: use Select Layout Engine. *(VS Code ends: run "DOT: Select Layout Engine".)* |
| Layout, out of time | The ENGINE layout was stopped after 2 hours. Another engine may manage it: use Select Layout Engine. |
| Layout, stopped | The ENGINE layout stopped unexpectedly. |
| Bars | File changed / Layout cancelled / button Reload |
| Log lines | `NAME: sent 1.3 MB in 13 ms`; `NAME: ready, N nodes, M edges`; `NAME: needs a layout, P of N nodes have positions`; `NAME: error, line L, column C` or `error, see the panel`; `NAME: cancelled`; `NAME: laid out with ENGINE in S s`; `NAME: the ENGINE layout ended: PROBLEM`; `NAME: the content policy blocked URI (DIRECTIVE)` |

## Known differences (say them in the README, T24)

- A web worker's call stack is about half of Node's main thread, and VS Code gives a layout 2 GB. A graph that needs
  very deep recursion may lay out in VS Code and fail here.
- JetBrains remote development (Gateway) is untested.
- No 50 MB limit.
- No keyboard shortcut for the preview.
- Markdown fences render on the preview's main thread, as in VS Code.
