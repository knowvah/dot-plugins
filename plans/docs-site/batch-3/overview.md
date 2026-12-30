# Batch 3: live samples

dot-engine's live sample (knowvah/dot-engine#473), copied ([D3](../decisions.md#d3-the-live-sample-is-copied-not-shared)):
editor on the left, drawing on the right, in the reader's browser.

Copy from `../dot-engine` at commit `5b8942fc`, as in batch 2, SPDX lines included.

| ID | Description | Agent | Writes | Depends on | Done |
|---|---|---|---|---|---|
| [T7](T7-fence-and-words.md) | The `dot sample` fence, its words, the engine's messages | inline | `docs-site/.vitepress/{sample-fence,sample-texts,sample-words}.ts`, `docs-site/.vitepress/theme/draw-messages.ts`, `docs-site/test/{sample-fence,sample-texts,draw-messages}.test.ts` | T3 | [x] |
| [T8](T8-component.md) | The component | inline | `docs-site/.vitepress/dot-grammar.ts`, `docs-site/.vitepress/theme/{DotSample.vue,DrawMessages.vue,use-dot-editor.ts}`, `docs-site/test/{dot-sample,dot-grammar}.test.ts`, `docs-site/test/helpers/**` | T7 | [x] |
