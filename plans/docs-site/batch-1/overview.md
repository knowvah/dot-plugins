# Batch 1: package and theme

The empty package, its place in the workspace, and the theme that may be missing. No page yet.

| ID | Description | Agent | Writes | Depends on | Done |
|---|---|---|---|---|---|
| [T1](T1-package.md) | Workspace package, lockfile, test and type check setup | inline | `docs-site/{package.json,tsconfig.json,vitest.config.ts}`, `docs-site/test/workspace.test.ts`, `pnpm-workspace.yaml`, `package.json`, `pnpm-lock.yaml`, `vitest.config.ts`, `.gitignore`, `.github/workflows/ci.yml` (one comment) | none | [x] |
| [T2](T2-theme-source.md) | Find the theme, or do without | inline | `docs-site/.vitepress/theme-source.ts`, `docs-site/scripts/copy-brand-assets.mts`, `docs-site/test/theme-source.test.ts` | T1 | [x] |
