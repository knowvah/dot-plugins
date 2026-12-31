# T2 The components that draw in the browser

Shared text, constants and the check that a test can fail: [overview.md](overview.md#for-all-three).

## Task

Use the real engine, not a stand-in (D6). Each file needs `// @vitest-environment jsdom`, and, as
`packages/core/src/element.test.ts` does, `GV_TEXT_MEASURER=estimate` and `GV_FONT_QUIET=1` in `process.env`, because
jsdom defines `document` but cannot measure text.

- `packages/core/src/element.test.ts`: `<dot-diagram engine="nop2">` draws `KEPT_ROUTE`; and with a graph where `b` has
  no `pos`, the element shows an error that starts with `node b` and says `has no position`.
- `packages/vitepress/src/client.render.test.ts` (new): the whole way. Render the client fence with `dotMarkdown`, put
  the HTML in a `div`, take `graph` and `engine` from the `dotdiagram` tag, mount `DotDiagram` with them, wait for
  `KEPT_ROUTE`. Planning ran this chain and it passes.
- `packages/react/src/index.render.test.tsx` (new): mount `<DotDiagram dot={POSITIONED_DOT} engine="nop2" />` with
  `createRoot`, wait for `KEPT_ROUTE`. No `act`: the engine finishes at a moment the test does not control, and React
  then warns about an update outside `act` (found in review; the first version used it).

Wait with `vi.waitFor`. Unmount at the end of each test.

## Read

`packages/core/src/element.test.ts`, `packages/vitepress/src/client.race.test.ts`,
`packages/react/src/index.race.test.tsx`, `packages/vitepress/src/client.ts`, `packages/react/src/index.tsx`.

## Acceptance criteria

- Given a positioned graph and `nop2`, when the component is mounted, then its SVG has `KEPT_ROUTE`.
- Given a node without a position, when `<dot-diagram engine="nop2">` is connected, then the error names that node.
