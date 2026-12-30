# T3 Registry of languages

Issue #114. Decisions: [D4](../decisions.md#d4-a-language-is-one-module-with-everything-in-it),
[D5](../decisions.md#d5-the-pages-are-in-docs-sitepages).

## Task

From dot-engine's `docs-site/.vitepress/i18n.ts` and `theme/strings.ts`:

- `pages.ts`: walks a folder of pages (no dot-folders, no `public/`, no language folders). T5 and T6 use it as well;
  dot-engine has this twice only because its scripts cannot import TypeScript.
- `locale.ts`: the types, and `ALL_LOCALE_PREFIXES`. Types and data only, so that Node can load a language module that
  imports them with `import type`.
- `i18n.ts`: finds `locales/*.ts` with `readdirSync` and `import()`. Keep the comment that says why it is not
  `import.meta.glob`. `assertLocaleComplete`, `navFor`, `sidebarFor`, the English labels.
- `theme/strings.ts`: only the texts that `DotSample`, `DrawMessages` and `StaleBanner` show, plus `pickStrings`. It
  goes to the browser, so it imports nothing from Node.

Navigation for now: Home and Examples. #115 to #124 add their pages, so make adding one a single entry.

## Interface out

```ts
// locale.ts
export interface DocsLocale {
  label: string;                    // in the language itself: 'Español'
  lang: string;                     // 'es-ES'
  ui: NavLabels;
  components: ComponentStrings;     // theme/strings.ts
  vitepress: ThemeWords;            // T4
  samples: SampleWords;             // T7
}
// pages.ts
export function markdownPages(root: string, skipFolders?: readonly string[]): string[];  // relative, sorted
// i18n.ts
export const LOCALES: Readonly<Record<string, DocsLocale>>;  // by prefix: 'es'
export function assertLocaleComplete(root: string, prefix: string): void;
```

Declare `ThemeWords` and `SampleWords` here as empty shapes only if the type check needs them before T4 and T7.

## Acceptance criteria

- Given `ALL_LOCALE_PREFIXES`, then it equals `docsLocales` in `packages/language/data/dot-table.json`.
- Given a fixture language with a page missing, then `assertLocaleComplete` throws and lists that page.
- Given a complete one, then it passes; dot-folders, `public/` and other languages do not count as English pages.
- Given the prefix `/xx`, then every link of its navigation and sidebar starts with `/xx/`; the English ones have none.
- Given no file in `locales/`, or no such folder, then `LOCALES` is empty.
- Given an unknown `lang`, then `pickStrings` returns English.

## Quality bar, observability, rollback

The README's gates. Observability: N/A, no new observable operations. Rollback: reversible.
