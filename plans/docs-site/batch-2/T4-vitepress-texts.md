# T4 VitePress's own texts

Issue #114. Decision: [D4](../decisions.md#d4-a-language-is-one-module-with-everything-in-it).

## Task

VitePress writes "Next page", "Search", "TIP" and "Copy Code" in English unless told otherwise. Copy how dot-engine
replaces them, without the 23 translations:

- `theme-words.ts`: the interface `ThemeWords` from `theme-words/words.ts`, with `themeTexts(words)` and
  `searchTexts(byPrefix)` from `theme-words/index.ts`.
- `theme-markdown.ts`: `themeMarkdown` from `theme-words/markdown.ts`.

In dot-engine these read a table of all languages. Here the caller passes the words, `Record<prefix, ThemeWords>`, taken
from `LOCALES` in T9. #140 lists the texts that must be covered; check the interface against that list.

## Read

`../dot-engine`: `docs-site/.vitepress/theme-words/{words,index,markdown,es}.ts`, `test/docs/theme-words.test.ts`.

## Interface out

```ts
export function themeTexts(words: ThemeWords): object;                              // for a locale's themeConfig
export function searchTexts(byPrefix: Readonly<Record<string, ThemeWords>>): object; // search.options.locales
export function themeMarkdown(md: MarkdownLike, byPrefix: Readonly<Record<string, ThemeWords>>): void;
```

## Acceptance criteria

- Given words for `xx`, then a page under `xx/` gets them for the code button, `::: tip`, `::: warning` and the label of
  a heading's link; the text of the page itself is unchanged, also where it contains "Copy Code".
- Given a title written by the author, or an English page, then nothing is replaced.
- Given a VitePress without one of the Markdown rules, then it throws and names the rule.
- Given the words, then `themeTexts` and `searchTexts` put every field somewhere: a test counts them.

## Quality bar, observability, rollback

The README's gates. Observability: N/A, no new observable operations. Rollback: reversible.
