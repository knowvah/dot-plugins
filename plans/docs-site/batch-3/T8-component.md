# T8 The component

Issue #114.

## Task

- `dot-grammar.ts`: the DOT grammar for highlighting, from `packages/vscode/syntaxes/dot.tmLanguage.json`, with the
  aliases `graphviz` and `gv`. dot-engine keeps the same grammar as TypeScript; a third copy here would drift.
- `theme/use-dot-editor.ts`, `theme/DotSample.vue`, `theme/DrawMessages.vue`: copied. The engine import is the published
  package. Highlighting uses `shiki/core` with the JavaScript engine, no WASM.

What a sample does (dot-engine#473): it redraws while the reader types; "Reset" brings the first text back and the focus
to the editor; a text that cannot be drawn shows the error and keeps the last drawing, dimmed; warnings show only after
the reader changed something; it starts when scrolled near; on a phone the drawing is below the editor; without
JavaScript the text is there; editor and drawing have names for screen readers. It imports neither dot-explorer nor
anything of dot-engine's playground.

## Read

`../dot-engine/docs-site/.vitepress/theme/{DotSample.vue,DrawMessages.vue,use-dot-editor.ts}`.

## Interface out

`DotSample.vue` with the props `source: string` (percent-encoded) and `engine: string`; `dotLang` for T9.

## Acceptance criteria (component tests in jsdom, with a stand-in for `IntersectionObserver` and `vitepress`'s `useData`)

- Given a sample out of view, then nothing is drawn; once it comes near, the drawing appears.
- Given new text, then after the delay the drawing changes; given Reset, then text and drawing are the first ones, and
  the button is gone.
- Given a broken text, then the last drawing stays, and the box shows the error and says that the drawing is old.
- Given two samples on a page, then no `id` occurs twice.
- Given server rendering, then the HTML contains the DOT text.
- Given a component that is removed while a redraw waits, then nothing is drawn any more.
- Given the grammar, then a DOT keyword, a string and a comment are highlighted differently.

## Quality bar, observability, rollback

The README's gates. The type check does not read `.vue` files, so keep logic in the `.ts` files.
Observability: N/A, no new observable operations. Rollback: reversible.
