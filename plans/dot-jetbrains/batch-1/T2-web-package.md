# T2: Web package, protocol and host link

## Task
Create the private workspace package `dot-jetbrains` that holds the TypeScript for the pages, with the message types
and the link between a page and Kotlin.

## Writes
`packages/jetbrains/{package.json,tsconfig.json,esbuild.config.mjs}`,
`packages/jetbrains/src/web/{protocol.ts,host.ts,host.test.ts}`, root `pnpm-lock.yaml`

## Reads
[protocol.md](../protocol.md), `packages/vscode/{package.json,esbuild.config.mjs,tsconfig.json}`,
`packages/vscode/src/explorer-protocol.ts`

## Interface and notes
- `package.json`: `"private": true`, `"type": "module"`, scripts `build` (`node esbuild.config.mjs`), `typecheck`,
  `test` (`vitest run`), `engines.node >=26`. Dev dependencies only, at the versions `packages/vscode` uses:
  `@knowvah/dot-core`, `@knowvah/dot-explorer`, `@knowvah/dot-markdown-it` (`workspace:*`), `@knowvah/dot-engine`,
  `esbuild`, `jsdom`, `typescript`, `vitest`, `@types/node`. Nothing new.
- `protocol.ts`: types only, exactly the messages in protocol.md, for both pages.
- `host.ts`: `post(message)` and `onMessage(handler)`. `post` queues until `window.dotHostReady()` has been called.
- `esbuild.config.mjs`: for now one placeholder entry per page (`preview`, `explorer`, `markdown`) written to
  `build/generated/web/web/`; iife, browser, es2022, minified. T3, T9, T14 and T16 extend it.
- The root vitest config picks the package up by itself (`projects: ['packages/*']`); coverage counts `src/**`.

## Acceptance criteria (write these tests first)
- Given `window.dotHost` is not yet defined, when `post` is called twice and then `window.dotHostReady()` runs, then
  both messages reach `dotHost` in order, as JSON text.
- Given a handler from `onMessage`, when `window.dotReceive({type:"changed"})` is called, then the handler gets that
  object.
- Given `volta run --node 26.3.1 pnpm --filter dot-jetbrains build`, when it finishes, then `build/generated/web/web/`
  holds `preview.js`, `explorer.js` and `markdown.js`.
- Given `pnpm install --frozen-lockfile` on the new lockfile, when it runs, then it succeeds.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T2): ...`.

**Observability:** N/A: no observable operations.
**Rollback:** Reversible. Revert the commit.
