# T7 The fence, its words, the engine's messages

Issue #114. Decision: [D6](../decisions.md#d6-three-kinds-of-dot-block-as-on-dot-engines-site).

## Task

- `sample-fence.ts`: a block ` ```dot sample [engine=<name>] ` becomes `<DotSample source engine>`. Any other block goes
  to the rule that was there before. An unknown engine or option fails the build and names the page.
- `sample-texts.ts`: replaces the words that a drawing shows with those of the page's language, at build time.
- `sample-words.ts`: `SAMPLE_TEXTS`, the English words of this site's samples, `KEPT`, the ones that stay, and the type
  `SampleWords` that a language module fills in. Start with the words of T9's page; do not copy dot-engine's list.
- `theme/draw-messages.ts`: draws and collects Graphviz's errors and warnings. Import the types from the published
  `@knowvah/dot-engine`; it exports `renderSvg`, `agseterrf` and `EngineName` (checked in 2.21.3).

Take the list of engines from what the published engine or `@knowvah/dot-core` exports, if it does, not from a copy.

## Read

`../dot-engine`: `docs-site/.vitepress/{sample-fence,sample-texts}.ts`, `theme/draw-messages.ts`, and
`test/docs/{sample-fence,sample-texts,draw-messages}.test.ts`.

## Interface out

```ts
export type TranslateSample = (source: string, page: string) => string;
export function sampleMarkdown(md: MarkdownLike, translate?: TranslateSample): void;
export function translateForPage(byPrefix: Readonly<Record<string, SampleWords>>): TranslateSample;
export function scopeSvgIds(svg: string, prefix: string): string;
export function drawWithMessages(lib: DrawLibrary, source: string, engine: EngineName): DrawResult; // { svg, messages }
```

## Acceptance criteria

- Given ` ```dot ` and ` ```graphviz `, then the earlier rule draws them, with their words translated.
- Given a sample with quotes, `{{ }}` and `</script>`, then the component receives exactly that text.
- Given `engine=bogus`, then the error names the page and the engine; every engine that is allowed draws a graph.
- Given a node called `diamond` with `shape=diamond`, then the name is not translated.
- Given two words of one sample with the same translation, then the build fails, since two nodes would become one.
- Given a syntax error, then `svg` is null and the message names the line; given an unknown shape, a drawing and a
  warning. The engine's earlier message handler is back afterwards, also after an error.

## Quality bar, observability, rollback

The README's gates. Observability: N/A, no new observable operations. Rollback: reversible.
