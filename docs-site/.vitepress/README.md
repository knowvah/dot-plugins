# The documentation site: notes for maintainers

VitePress does not publish this file: the pages are in `docs-site/pages/`. How to build and
preview the site is in [CONTRIBUTING.md](../../CONTRIBUTING.md#the-documentation-site). The
commands below are run in `docs-site/`.

## Add a page

1. Write `pages/<name>.md`.
2. Add it to `PAGES` in [`i18n.ts`](i18n.ts), with its label in `NavLabels` ([`locale.ts`](locale.ts)) and
   in `EN`.
3. Add the words that its graphs show to [`sample-words.ts`](sample-words.ts): to `SAMPLE_TEXTS` if a
   translation changes them, or to `KEPT` if they are names or code. A test lists the missing ones.
4. For a page in `PAGES`, change the tests too: the labels of the test's language in
   `test/helpers/locale.ts` and `test/fixtures/locales/xx.ts`, and the menus that `test/i18n.test.ts`
   and `test/config.test.ts` expect.

**A new English page makes every registered language incomplete, and the build fails.** This is on
purpose: VitePress has no fallback, so the language menu would lead to a page that is not there.
Translate the page in the same change, or remove the module of the language until it has the page.

### The page of a plugin

- It is `pages/plugins/<name>.md`, with the name of its folder in `packages/`.
- List it in `PAGES` for the sidebar only (`in: ['sidebar']`): the menu at the top has no room for all.
- Replace the plugin's link to its README in [`choose-a-plugin.md`](../pages/choose-a-plugin.md) with
  one to the page. A test accepts either. When all plugins have a page, change the sentence on
  `client` in "Getting started" too: it sends readers to the README.
- Do not explain again what the plugins share. Link to it:

  | Link | About |
  | --- | --- |
  | `/getting-started#engine-version` | the versions of dot-engine and Node |
  | `/getting-started#fence-options` | `engine=`, `no-render`, `client`, `build` |
  | `/getting-started#dark-mode` | `useCurrentColor`, and the CSS that goes with it |
  | `/getting-started#errors` | the panel, and `onError` |
  | `/getting-started#large-graphs` | dot-explorer and `timeout` |
  | `/choose-a-plugin#build-or-browser` | drawing when the site is built, or in the browser |

  These anchors are fixed, in translations too: the lint of the translations looks for them.

Some sentences on these pages describe a defect, and link to its issue: #147, #148, #153, #155, and
#154 for the size of dot-explorer. Change them when it is fixed. With #147, change all of these:

- in "Getting started", the section "Dark mode": step 1 on the labels, step 2 with the CSS, the tip on
  `fontcolor`, and the sentence on VS Code
- the same rules in [`custom.css`](theme/custom.css), and the test "the CSS for dark mode" in
  `test/page-facts.test.ts`
- the note on `fontcolor` under "Graphs" below

"Choose a plugin" describes version 1.9.0 of the extension for VS Code. When 1.10.0 is in both shops,
add that it completes names and finds errors.

- Code review: the site is deployed from `main`, and readers install from npm. Revisit when a fix is
  merged before its release: keep the sentence on the defect until the release is on npm.
- Code review: the steps of "Getting started" were followed by hand, with the newest packages of that
  day. Revisit after a release or an upgrade of VitePress: follow them in an empty folder.

### Graphs

| Block | Shows |
| --- | --- |
| ` ```graphviz ` | the drawing, made when the site is built |
| ` ```dot sample ` | a live sample: an editor and the drawing, in the reader's browser |
| ` ```dot ` | the source, highlighted |

The first two take `engine=<name>`, for example ` ```dot sample engine=neato `. A test draws all
those of the English pages, and fails on an error or a warning. The build fails on a ` ```graphviz `
block that cannot be drawn, in any language.

A drawing that is made with the site takes the colour of the text, in light and dark mode. A label
does so too, also on a node with a fill: give it a `fontcolor` there, such as `"#111111"`. For `black`
dot-engine writes no colour, so such a label changes with the text too.

For boxes, use `::: tip` and `::: warning` only. The titles of VitePress's other boxes have no
translation here.

## Add a language

1. Translate every page into `pages/<prefix>/`, with the same names. The prefix is one of
   `ALL_LOCALE_PREFIXES` in [`locale.ts`](locale.ts).
   - Leave the code blocks as they are, byte for byte. The words in graphs are replaced when the
     site is built.
   - Keep the `{#name}` of a heading, and the HTML of the error panel in "Getting started": the plugin
     shows it in English. When the English panel changes, change it in every language.
   - Start the links to other pages with `/<prefix>/`.
   - Put the hash of the English page into the front matter, as `sourceHash: <hash>`.
     `node scripts/i18n-hash.mts pages/examples.md` prints it.
2. Write `.vitepress/locales/<prefix>.ts` **last**: the language is registered as soon as that file
   exists. It has all texts of the language: its name, the description for search engines, the
   labels, the texts of our components, those of VitePress itself, and the words in the graphs:

   ```ts
   import type { DocsLocale } from '../locale.ts';

   export default {
     label: 'Español',
     lang: 'es-ES',
     // …
   } satisfies DocsLocale;
   ```

   Keep `satisfies DocsLocale`: with it the type check finds a missing text. Use `import type` and
   nothing else from our files, because Node loads the module as it is.
3. Run the tests. The lint (`test/translation-lint.test.ts`) reads every page of every registered
   language.

When an English page changes, its translations are out of date. The build still passes, and such a
page shows a banner with a link to the English one. `node scripts/i18n-status.mts` lists what is
missing or out of date. After you update a translation, update its `sourceHash`.

## The theme

`@knowvah/theme` is a private package on GitHub Packages. It is an optional dependency, and the
lockfile has its address and hash, so nobody needs an `.npmrc` to install this repository. Do not add
one for the `@knowvah` scope: the other `@knowvah` packages come from npm.

To update it, change its version in `docs-site/package.json`, and with a token for GitHub Packages in
your own npm configuration run, in the root of the repository:

```bash
pnpm install --lockfile-only '--config.@knowvah:registry=https://npm.pkg.github.com'
```

The lockfile must not change in other places. With `DOCS_REQUIRE_THEME=1`, as in the deployment, the
build fails if the theme is not installed.

- `pnpm outdated -r` stops with `ERR_PNPM_FETCH_404`, because it looks for the theme on npm. Use
  `pnpm outdated -r --no-optional`, and look at the theme's own page for its versions.
- `pnpm update -r` keeps the theme's entry in the lockfile (tried without a token, pnpm 10.34.5).
- Code review: `@knowvah/theme` 0.3.0 declares no licence and is outside the public audit. Revisit if
  licence or SBOM checks are added.

## Other packages

- Code review: `@knowvah/dot-engine` is locked at 2.21.3 (2.24.2 is out). Revisit when the workspace
  bumps dot-engine; move all packages together.
- Code review: `shiki` 2.x is held by VitePress 1.6.4. Revisit `shiki`, `@shikijs/themes` and
  `@vitejs/plugin-vue` with a VitePress upgrade.
- Code review: `js-yaml` 4.3.2, which `packages/eleventy` gets from `@11ty/eleventy` for its tests, has
  an advisory (high). Revisit at the next update of the dependencies.
- `@vitejs/plugin-vue` 5 asks for Vite 5 or 6. `pnpm coverage` in the root runs the tests of the site
  with the root's Vite 7, which it does not promise to support. The tests pass; if they fail there
  and not in `docs-site/`, look here first.
- `tsc` does not read `.vue` files, and `vue-tsc` 3.4.5 does not start with TypeScript 7. So the
  components have as little script as possible: put logic in a `.ts` file beside them, where it is
  checked.

## Deployment

The **Docs** workflow (`.github/workflows/docs.yml`) builds the site on every pull request to `main`,
and deploys it to GitHub Pages from `main`. A run by hand on another branch builds it and deploys
nothing.

### Set it up, once

1. Decide about forks. GitHub
   [says](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility)
   that forks of a public repository may be able to read a private package that the repository may
   read, and a pull request can change what the workflow runs. So with the next step the theme may be
   readable for whoever opens a pull request. To see each one before it runs, choose "Require
   approval for all external contributors" in **Settings → Actions → General**.
2. Give this repository read access to `@knowvah/theme`: the settings of the package, "Manage Actions
   access".
3. **Settings → Pages**: choose the source "GitHub Actions".
4. The domain, [in this order](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site),
   so that nobody else can take it: verify it for the organisation, set `dot-plugins.knowvah.com` in
   **Settings → Pages**, create the DNS record, and turn on "Enforce HTTPS" when the certificate is
   there.

The site is built for the root of its domain. Until step 4 is done, it is served below a folder,
looks unstyled, and the job `check` fails.

### Look at it before a deployment that changes how it looks

No test looks at the built site. Run `docs:build` and `docs:preview`, and look at the start page, the
examples, "Getting started" and "Choose a plugin", in light and dark mode and on a narrow screen:

- The drawing is in the middle, in the colour of the text, without a white box behind it.
- The live sample draws, follows a change of the text, shows an error for a broken text, and
  **Reset** brings the first text back.
- The error panel in "Getting started" can be read, and the tables are not wider than the screen, or
  scroll by themselves.

### When it fails

| What it says | What to do |
| --- | --- |
| `@knowvah/theme is not installed` | The step that installs has a warning about it. If the download failed, run the job again. If access was refused, see step 2 |
| Pages is not enabled | Step 3, and run the job again |
| No artifact for the deployment | It is kept for 30 days. Run the workflow on `main` instead |
| A dead link, or a page that a language does not have | Correct the page, or see "Add a page" |
| `check` fails for the logo only | Step 4: the domain is not set |
| `check` fails for the page too | The DNS record or the certificate of the domain, in **Settings → Pages** |

A failed run leaves the earlier site in place.

### Bring an earlier site back

Revert the change on `main`; that deploys again, and it lasts. If that takes too long, open the last
good run of the workflow on `main` and choose "Re-run all jobs". This works for 30 days after that
run, and only until the next push to `main`.

## What comes from dot-engine

The live samples and the language setup were copied from the documentation of
[dot-engine](https://github.com/knowvah/dot-engine), `docs-site/` at commit `5b8942fc`. Such a file
starts with `SPDX-License-Identifier: EPL-2.0` and keeps that licence; the others are under the MIT
licence of this repository. To compare again, start with these:

| Here | There | Difference |
| --- | --- | --- |
| `theme/DotSample.vue`, `theme/use-sample.ts`, `theme/use-dot-editor.ts` | `theme/DotSample.vue`, `theme/use-dot-editor.ts` | the published `@knowvah/dot-engine`; it and shiki are loaded when a sample comes into view (`theme/dot-tools.ts`), and a failed download shows a message; links that run a script are removed (`theme/safe-svg.ts`) |
| `theme/DrawMessages.vue`, `theme/draw-messages.ts` | the same | uses the published `@knowvah/dot-engine` |
| `sample-fence.ts`, `sample-texts.ts` | the same | the engines come from a type of dot-engine; the words are passed in; a block or a word that cannot work stops the build |
| `sample-words.ts` | `sample-words/` | the words of this site; translations are in the language module |
| `theme-words.ts`, `theme-markdown.ts` | `theme-words/` | the words are escaped; translations are in the language module |
| `site-config.ts`, `i18n.ts`, `locale.ts`, `pages.ts`, `theme/strings.ts` | `config.ts`, `i18n.ts`, `theme/strings.ts` | only what this site has; no pages that wait for a translation |
| `source-hash.ts`, `../scripts/i18n-*.mts`, `theme/StaleBanner.vue` | `scripts/`, `theme/` | TypeScript; the banner is on the start page too |
| `../test/helpers/lint.ts` | `test/helpers/docs.ts` | reads the pages with VitePress's own parser; a live sample is a block here, not a tag |
