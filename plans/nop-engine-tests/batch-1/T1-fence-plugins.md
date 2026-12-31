# T1 Fences in the four Markdown plugins

Shared text, constants and the check that a test can fail: [overview.md](overview.md#for-all-three).

## Task

Add two tests to each file, with the helper that the file already has (`render`, `renderFence` or `transform`):

| File | Build mode, `engine=nop2` | Client mode, `engine=nop2 client` |
|---|---|---|
| `packages/markdown-it/src/index.test.ts` | output has `KEPT_ROUTE` | `<dot-diagram>` with `engine="nop2"` |
| `packages/vitepress/src/markdown-it.test.ts` | same | `<DotDiagram>` with `engine="nop2"` |
| `packages/eleventy/src/index.test.ts` | same | `<dot-diagram>` with `engine="nop2"` |
| `packages/docusaurus/src/index.test.ts` | `dangerouslySetInnerHTML` has `KEPT_ROUTE` | `DotDiagram`, attribute `engine` is `nop2` |

In client mode the graph must also arrive unchanged: decode the `graph` attribute (`decodeURIComponent`), or parse the
`dot` expression for Docusaurus, and compare it with `POSITIONED_DOT`. markdown-it's fence content ends with a newline.

## Read

The four test files, and `packages/core/src/core.test.ts:195` for the pattern.

## Acceptance criteria

- Given a positioned graph in a fence with `engine=nop2`, when the page is built, then the SVG has `KEPT_ROUTE`.
- Given the same fence with `client`, when the page is built, then the component gets `nop2` and the unchanged graph,
  and the output has no `<svg`.
