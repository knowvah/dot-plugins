# Contributing

Thanks for helping improve **dot-plugins**. This is a pnpm workspace; the
framework-agnostic render engine lives in `@knowvah/dot-core` and each generator
gets a thin adapter package.

## Local development

```bash
pnpm install
pnpm -r build      # build every package (do this first — see below)
pnpm -r test       # test every package
pnpm -r typecheck
```

Build before typecheck/test: the adapter packages resolve `@knowvah/dot-core`'s
types through its `exports` → `dist/*.d.ts`, which do not exist on a clean
checkout. Typechecking first fails with `Cannot find module '@knowvah/dot-core'`.

## Conventional Commits are required

Versions are computed from commit history, so every commit (and every squash-PR
title) **must** follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<optional scope>): <description>
```

Allowed types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `ci`,
`perf`, `style`.

How the type maps to a version bump:

| Commit | Bump |
| --- | --- |
| `fix: …` | patch (`1.0.0` → `1.0.1`) |
| `feat: …` | minor (`1.0.0` → `1.1.0`) |
| `feat!: …` or a `BREAKING CHANGE:` footer | major (`1.0.0` → `2.0.0`) |
| `chore` / `docs` / `ci` / `refactor` / `test` / `style` / `perf` | no release |

All seven npm packages share one version. The largest bump that any of them needs
applies to all, so a breaking change in one gives every package a new major
version. release-please's `linked-versions` plugin does this.

To add an npm package, list it there as well as under `packages`, and start it at
the version the others have now, in both its `package.json` and
`.release-please-manifest.json`. Starting at `0.0.0` can move every package back to
1.0.0.

release-please attributes a commit to a package by the file paths it touches, so
scope your changes to the package(s) they affect. That decides which changelog the
commit appears in.

## How a release happens

Releases are automated — you never bump a version or publish by hand:

1. Land Conventional-Commit PRs on `main`.
2. [release-please](https://github.com/googleapis/release-please) maintains a
   single open **release PR** that gives every npm package the same new version
   and updates the CHANGELOGs.
3. A maintainer merges the release PR. That cuts per-package git tags + GitHub
   Releases and publishes to npm via OIDC trusted publishing (no `NPM_TOKEN`;
   provenance is automatic). `workspace:*` deps are rewritten to real versions
   at publish time.
4. The same run copies the packages to GitHub Packages, but only if every npm
   publish succeeded. If one failed, fix npm first, then run the **Backfill
   GitHub Packages** workflow with the versions that are missing.

A new package needs its first version published to npm by hand: npm only lets
you add a trusted publisher to a package that already exists.

`dot-vscode` is `private` and excluded from the npm release; it ships to the VS
Code Marketplace / Open VSX separately.
