# T2 Find the theme, or do without

Issue #114. Decision: [D2](../decisions.md#d2-without-the-theme-the-site-still-builds-but-is-never-deployed-that-way).

## Task

- `.vitepress/theme-source.ts`: a pure function that takes a resolver and the environment and returns what the build
  uses, and a thin caller that passes `createRequire(import.meta.url).resolve` and `process.env`. Resolve
  `@knowvah/theme/vitepress`, not the folder: without a token pnpm leaves a link that points nowhere.
- `scripts/copy-brand-assets.mts`: copies `@knowvah/theme/assets/knowvah_logo.svg` to
  `pages/public/knowvah_logo.svg`, because VitePress wants a URL for the logo and the icon. Without the theme it
  removes an old copy and says so. dot-engine's `docs-site/copy-brand-assets.mjs` is the model.

## Interface out (T9, T10)

```ts
export const REQUIRE_THEME_ENV = 'DOCS_REQUIRE_THEME';
export type ThemeSource =
  | { installed: true; css: string }      // absolute path of the theme's VitePress CSS
  | { installed: false; warning: string };
/** Throws when the theme is missing and the environment requires it. */
export function findTheme(resolve: (id: string) => string, env: NodeJS.ProcessEnv): ThemeSource;
```

## Acceptance criteria

- Given a resolver that finds the theme, then `installed` is true with its path.
- Given one that throws `MODULE_NOT_FOUND` and no variable, then `installed` is false, and the warning says that the
  site is built without the Knowvah look.
- Given the same with `DOCS_REQUIRE_THEME=1`, then it throws, and the message names `@knowvah/theme` and "Manage
  Actions access". It contains no path and no token.
- Given another error from the resolver, then that error is passed on.
- Given the script with the theme installed, then the logo is a byte-for-byte copy; without it, no logo is left.

## Quality bar, observability, rollback

The README's gates. Observability: the one warning of the build. Rollback: reversible.
