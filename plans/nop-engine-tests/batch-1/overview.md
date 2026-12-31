# Batch 1: tests

| ID | Description | Agent | Writes | Depends on | Done |
|---|---|---|---|---|---|
| [T1](T1-fence-plugins.md) | Fences in the four Markdown plugins | inline | `packages/{markdown-it,eleventy,docusaurus}/src/index.test.ts`, `packages/vitepress/src/markdown-it.test.ts` | none | [x] |
| [T2](T2-browser-components.md) | The components that draw in the browser | inline | `packages/core/src/element.test.ts`, `packages/vitepress/src/client.render.test.ts` (new), `packages/react/src/index.render.test.tsx` (new) | none | [x] |
| [T3](T3-editor-previews.md) | The previews of both editors | inline | `packages/vscode/src/{render-request,markdown}.test.ts`, `packages/jetbrains/src/web/preview/render-request.test.ts`, `packages/jetbrains/src/web/markdown/bridge.test.ts` | none | [x] |

## For all three

The graph and the route that only `nop2` keeps (D5):

```ts
/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';
```

`nop` and `nop1` draw that edge as `M54.33,-18C64.8,-18 76.95,-18 88.29,-18`, and every other engine draws it
differently again, so a test that looks for `KEPT_ROUTE` fails if the engine's name is lost or cut on the way.

**Show that each new test can fail:** change `nop2` to `nop` in the fence or the call, see the test fail, change it
back. Record it in the journal, one line per file. The tests pass from the start, so this replaces the red step.

Observability: N/A, no new observable operations. Rollback: reversible. Issue for the commit footer: #94.
