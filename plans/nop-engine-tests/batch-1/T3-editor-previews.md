# T3 The previews of both editors

Shared text, constants and the check that a test can fail: [overview.md](overview.md#for-all-three).

## Task

- `packages/vscode/src/render-request.test.ts`: a request with `engine: 'nop2'` gives an SVG with `KEPT_ROUTE`. The
  "no position" test is there already.
- `packages/vscode/src/markdown.test.ts`: a fence with `engine=nop2` gives `KEPT_ROUTE`, with and without `client`
  (that preview runs no scripts, so it draws both itself).
- `packages/jetbrains/src/web/preview/render-request.test.ts`: the same `nop2` test, and the "no position" test as in
  VS Code (D7). Its request always needs `useCurrentColor`.
- `packages/jetbrains/src/web/markdown/bridge.test.ts`: a block with `engine=nop2` is drawn with `KEPT_ROUTE`. Follow
  the test "uses a block's own engine before the default".

That `// engine: nop2` selects `nop2` is tested already, in `packages/vscode/src/preview.test.ts` and in
`packages/jetbrains/src/test/resources/engine-cases.json`. Do not repeat it.

Do not run `test:vscode`, `smokeTest` or `runIde`. This change does not need them: no shipped file changes.

## Read

The four test files, and `packages/jetbrains/src/web/markdown/{bridge,fence-info}.ts`.

## Acceptance criteria

- Given a positioned graph and `nop2`, when either editor's preview renders it, then the SVG has `KEPT_ROUTE`.
- Given a node without a position, when the JetBrains preview renders it with `nop`, then there is no SVG and the
  error's `friendlyMessage` starts with `node b` and says `has no position`.
- Given a Markdown fence with `engine=nop2`, when either editor's Markdown preview renders it, then it has `KEPT_ROUTE`.
