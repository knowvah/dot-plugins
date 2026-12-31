# Decisions

All were taken without the maintainer (`--unattended`), on the evidence named. Each can be undone by a later commit.

## Auto-confirmed (unattended)

### D1 How the private theme is installed

**Context.** `@knowvah/theme` is private and only on GitHub Packages. The siblings point the whole `@knowvah` scope
there in a committed `.npmrc`. This repository is public, publishes seven `@knowvah` packages to npm, and installs the
whole workspace in 7 workflow jobs.

**Decision.** `docs-site` lists the theme under `optionalDependencies`, at the exact version `0.3.0`. The lockfile
holds its tarball URL and its hash. There is no `.npmrc`. Two settings in the root `package.json` keep React out:
the override `"@knowvah/theme>@heroicons/react": "-"`, and a `packageExtensions` entry that makes the theme's peer
`react` optional. The site uses only the theme's CSS and logo.

**Consequences.** A machine with a token gets the theme. One without it skips the theme, and the install still
succeeds. A new version of the theme needs the command in T1.

**Evidence**, tried in a copy of this workspace with pnpm 10.34.5:

- `install --frozen-lockfile` passes with a token and without one; without it only the theme is missing.
- With the scope pointed at GitHub Packages for one command, pnpm records `integrity` and `tarball` for the theme.
- An unrelated `pnpm add` without that setting keeps the entry.
- Without the two settings, the lockfile gives `vitepress` in `packages/vitepress` a React peer.

| Turned down | Why |
|---|---|
| A committed `.npmrc` for the scope | Nobody without a token could install the repository, and `npm publish` in `release.yml` would go to GitHub Packages unless every published package got a new `publishConfig` |
| The tarball URL as the version | pnpm 10.34.5 then writes no `integrity`; dot-atlassian's `.npmrc` records that this broke its CI |
| A folder outside the workspace | The issue asks for a workspace package |
| Copying the theme's CSS into this repository | The package is private; publishing it is the maintainer's decision |

### D2 Without the theme the site still builds, but is never deployed that way

**Decision.** If the theme is not installed, the build uses VitePress's own look, no logo, and prints one warning.
With `DOCS_REQUIRE_THEME=1` it fails instead, and names the package and the setting to change. The workflow sets that
on `main` and on pull requests from this repository, not on those from forks: GitHub does not promise that their token
can read the package.

**Corrected in the review.** This said that a fork's token cannot read the package. GitHub's documentation says that
forks of a public repository
[may be able to](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility),
once the repository itself may. The decision holds without that reason; what follows for the maintainer is step 1 in
[the README](README.md#for-the-maintainer).

**Turned down:** always failing (outside contributors could not preview a page); never failing (an unstyled site could
be deployed without anyone noticing).

### D3 The live sample is copied, not shared

**Decision.** Copy the component and what it needs from dot-engine's `docs-site/` at commit
`5b8942fc`, and name that commit in the README of T11. The copies import the published `@knowvah/dot-engine` where the
originals import the engine's source.

**Turned down:** sharing it as a package. It would need a release from dot-engine or a new published package here, for
about 500 lines that change rarely. The issue leaves the choice open.

### D4 A language is one module, with everything in it

**Decision.** `docs-site/.vitepress/locales/<prefix>.ts` holds all of a language: its name, `lang`, the navigation,
the texts of our components, VitePress's own texts and the words in the samples. dot-engine has these in four folders.
No language is registered by this mission.

**Consequences.** #125 adds a language with its pages and one file. The type check finds a missing text.

**Turned down:** dot-engine's four folders (the issue says "a language is one module"); copying the 23 sets of
VitePress texts now (they are translations, so they belong to #125, which can take them from dot-engine).

### D5 The pages are in `docs-site/pages/`

**Decision.** `srcDir: 'pages'`; pictures in `docs-site/pages/public/`.

**Why.** In dot-engine the pages share a folder with nothing else, because its package and tests are elsewhere. Here
`docs-site/` also holds `node_modules`, scripts and tests with Markdown fixtures. With their own folder, neither
VitePress nor the check for complete languages needs a list of what to skip.

### D6 Three kinds of DOT block, as on dot-engine's site

| Fence | Shows |
|---|---|
| ` ```dot sample [engine=<name>] ` | The live sample: editor and drawing, in the browser |
| ` ```graphviz [engine=<name>] ` | The drawing, made at build time by `withDot` with `renderLanguage: 'graphviz'` |
| ` ```dot ` | Highlighted source |

Drawings are made at build time (`mode: 'build'`, the plugin's default) and with `useCurrentColor`, so they fit both
colour schemes. dot-engine's site draws in the browser only because it shows its own unreleased source.

### D7 The build script is called `docs:build`

**Decision.** The package has no `build` script, so `pnpm -r build` and the jobs that run it do not build the site.
Its workflow does.

**Turned down:** `build`. The VS Code, JetBrains and release jobs would each build the site, and fail for reasons that
have nothing to do with them. `packages/vitepress` calls its demo `demo:build` for the same reason.

### D8 Licence of the copied files

**Decision.** A file copied from dot-engine keeps its line `SPDX-License-Identifier: EPL-2.0`. New files follow this
repository (MIT, no header). The package's `license` is `MIT AND EPL-2.0`, and the README of T11 says which is which.

**Why.** The repository already does this with the grammar in `packages/vscode/syntaxes`. Putting the files under MIT
is possible, since Knowvah owns both, but only the maintainer can decide it.

### D9 Packages

Only packages the issue names, or that the lockfile already holds at the same version: `vitepress`, `vue`, `shiki`,
`@shikijs/themes`, `@vitejs/plugin-vue`, `jsdom`, `vitest`, `typescript`, `@types/node`, `@knowvah/dot-engine`. The one
new package is `@knowvah/theme`. The brand typeface, `@fontsource/jetbrains-mono`, is **not** added, because the issue
does not name it: the theme falls back to the reader's monospaced font. The maintainer was told.
