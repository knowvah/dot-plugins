# T10 Build on pull requests, deploy from main

Issue #114. Decisions: [D1](../decisions.md#d1-how-the-private-theme-is-installed),
[D2](../decisions.md#d2-without-the-theme-the-site-still-builds-but-is-never-deployed-that-way). Write the file; never start it.

## Task

`.github/workflows/docs.yml`, in the style of `ci.yml`: actions pinned to a commit, comments that say why.

- **When:** pushes to `main`, pull requests to `main`, and by hand.
- **`build`**, with `contents: read` and `packages: read`: checkout, pnpm and Node as in `ci.yml`; let pnpm read the
  theme; `pnpm install --frozen-lockfile`; `pnpm --filter 'dot-plugins-docs^...' build`;
  `pnpm --filter dot-plugins-docs docs:build`; on `main` only, upload `docs-site/.vitepress/dist`.
- **`deploy`**, only on `main`, needs `build`, with `pages: write` and `id-token: write` and nothing else, in the
  environment `github-pages`. One deployment at a time, and a running one is not cancelled.
- `DOCS_REQUIRE_THEME` is `1` except on a pull request from a fork.

**The token.** Use `npm config set //npm.pkg.github.com/:_authToken "$GH_PACKAGES_TOKEN"`, as `release.yml` does, with
`secrets.GITHUB_TOKEN` in the environment of that step only. Do **not** use `registry-url` of `setup-node`: for
npm.pkg.github.com it also points the whole `@knowvah` scope there (its `src/authutil.ts` takes the owner as the scope),
and pnpm would then fetch dot-engine from GitHub Packages too.

**No `configure-pages`.** The base path is fixed, and the build job needs no access to Pages without it.

Commits, looked up on 2026-12-30: `upload-pages-artifact` v5.0.1 `184611a949513b20f61dfa428290541c8711cfdf`,
`deploy-pages` v5.0.1 `368f82528645a54fb793d4d04e342629a3f51346`. The others are in `ci.yml`.

An `on-call:` comment says what to do when the theme cannot be read (the package's "Manage Actions access") and when the
deployment says that Pages is not enabled (Settings, Pages, source "GitHub Actions").

## Acceptance criteria (a test reads the file as text; no new package for YAML)

- Given the file, then every `uses:` has a 40-digit commit, and no step has `registry-url`.
- Given its permissions, then only `deploy` can write, and only `pages` and `id-token`.
- Given a pull request, then neither the upload nor `deploy` runs.
- Given `actionlint`, if it is installed, then it reports nothing. Do not install it; say in the journal if it is missing.

## Quality bar, observability, rollback

The README's gates. Observability: the result of the workflow run; the deployment's URL is on the `github-pages`
environment. Rollback: reversible. Revert the commit, and the next push deploys the earlier site; or run the workflow of
an earlier commit again.
