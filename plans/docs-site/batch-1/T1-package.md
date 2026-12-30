# T1 Workspace package

Issue #114. Decisions: [D1](../decisions.md#d1-how-the-private-theme-is-installed),
[D7](../decisions.md#d7-the-build-script-is-called-docsbuild), [D9](../decisions.md#d9-packages).

## Task

Add `docs-site` to the workspace as the private package `dot-plugins-docs`, with its lockfile entries, a type check
and tests in the root coverage run.

- `docs-site/package.json`: `private: true`, `version: 0.0.0`, `type: module`, `license: "MIT AND EPL-2.0"`. Scripts
  now: `typecheck` (`tsc --noEmit`) and `test` (`vitest run`). No script called `build`.
  `devDependencies`, at the ranges the other packages use: `@knowvah/vitepress-plugin-dot` (`workspace:*`),
  `@knowvah/dot-engine` `^2.21.3`, `vitepress` `^1.6.4`, `vue` `^3.5.48`, `shiki` `^2.5.0`, `@shikijs/themes` `^2.5.0`,
  `@vitejs/plugin-vue` `^5.2.4`, `jsdom` `^31.3.0`, `vitest` `^5.1.2`, `typescript` `^7.1.2`, `@types/node` `^26.6.12`.
- `pnpm-workspace.yaml`: add `'docs-site'`.
- Root `package.json`, under `pnpm`: the override `"@knowvah/theme>@heroicons/react": "-"`, and
  `packageExtensions["@knowvah/theme"].peerDependenciesMeta.react.optional = true`.
- Root `vitest.config.ts`: add `'docs-site'` to `projects`, and `docs-site/.vitepress/**/*.ts` and
  `docs-site/scripts/**/*.mts` to the coverage `include`. Leave the thresholds and `exclude` alone.
- `docs-site/vitest.config.ts`: the Vue plugin, so that T8 can mount components; tests in `test/**/*.test.ts`.
- `docs-site/tsconfig.json`: like `packages/vitepress/tsconfig.json`, but `noEmit`, `allowImportingTsExtensions`, and a
  declaration for `*.vue`. Relative imports in this package name the `.ts` file, because Node runs the scripts directly.
- `.gitignore`: `docs-site/.vitepress/i18n-hashes.json`, `docs-site/pages/public/knowvah_logo.svg`.
- `.github/workflows/ci.yml`: its header comment quotes `test.projects: ['packages/*']`; correct the quote only.

### The lockfile, in two steps

1. Without the theme in `docs-site/package.json`: `volta run --node 26.3.1 pnpm install --lockfile-only`.
2. Add `"optionalDependencies": { "@knowvah/theme": "0.3.0" }`, then
   `volta run --node 26.3.1 pnpm install --lockfile-only '--config.@knowvah:registry=https://npm.pkg.github.com'`.

One step is not enough: GitHub Packages leaves out `peerDependenciesMeta`, so dot-engine's optional peer `canvas` would
be installed for every package. The credentials come from the user's own npm configuration. Do not read or print it.

## Read

`packages/vitepress/{package.json,tsconfig.json}`, `vitest.config.ts`, `release-please-config.json`,
`.release-please-manifest.json`, `scripts/unpublished-packages.sh`.

## Interface out

The package name `dot-plugins-docs`; `import x from './file.ts'` works in Node, vitest and VitePress's config.

## Acceptance criteria (tests in `docs-site/test/workspace.test.ts` where a file can show it)

- Given the lockfile, then `@knowvah/theme@0.3.0` has an `integrity` and a tarball on `npm.pkg.github.com`, is
  `optional`, and neither `canvas@` nor `@heroicons/react@` is a package in it.
- Given `git diff` of the lockfile, then lines are only added: no existing package changes its version or its peers.
- Given the release-please config and manifest, then neither names `docs-site`; and `docs-site` is private.
- Given no `.npmrc` with a `@knowvah` registry in the repository, then `pnpm install --frozen-lockfile` passes. Check it
  also with `NPM_CONFIG_USERCONFIG` set to an empty file and a new `--store-dir` under `$TMPDIR`, in a copy.
- Given `pnpm -r build`, then its output does not name `docs-site`.

## Quality bar, observability, rollback

The README's gates. Observability: N/A, no new observable operations. Rollback: reversible.
Record each direct dependency with version and licence in the journal.
