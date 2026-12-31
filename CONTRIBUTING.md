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

## The documentation site

`docs-site/` is the documentation site, built with VitePress. It draws its
graphs with the packages of this repository, so build those first:

```bash
pnpm --filter 'dot-plugins-docs^...' build
pnpm --filter dot-plugins-docs docs:dev      # follows your changes
pnpm --filter dot-plugins-docs docs:build    # fails on a dead link
pnpm --filter dot-plugins-docs docs:preview  # serves what docs:build made
```

Its look, `@knowvah/theme`, is a private package. Without access to it
`pnpm install` leaves it out, and the site has the plain look of VitePress. That
is fine for a preview.

The site is not released and has no version. The **Docs** workflow builds it on
every pull request to `main` and deploys it from `main`.
[docs-site/.vitepress/README.md](docs-site/.vitepress/README.md) says how to add
a page or a language, and has a section on the
[deployment](docs-site/.vitepress/README.md#deployment): how to set it up, what
can fail, and how to go back.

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

## Regenerating the attribute table

Completion, the checks and the attribute documentation in both editors read one table,
`packages/language/data/dot-table.json`: the attributes of DOT, their values, the color
names, and the languages the dot-engine documentation is published in. The table is
generated from dot-engine's feature catalogue at a pinned commit and from Graphviz's
color names at a pinned tag. Never edit it by hand.

**When:** the dot-engine documentation gained or changed an attribute or a value, or is
published in a new language.

```bash
node packages/language/scripts/generate-table.mjs <dot-engine commit> [Graphviz tag]
```

It needs Node 26 and the network, and prints the number of attributes and the languages
it found. Then:

1. **Move the pin.** Put the commit (and the tag, if it changed) into
   `PINNED_ENGINE_COMMIT` and `PINNED_GRAPHVIZ_TAG` in the script, and into
   `packages/language/src/table.test.ts`. The script without arguments must then write
   the committed file again.
2. **Run the checks:** `pnpm -r build`, `pnpm coverage`, and `./gradlew check` in
   `packages/jetbrains`. The Kotlin tests read the same table and the same fixtures. A
   test that names a count or the list of languages (`table.test.ts`, `DotTableTest.kt`)
   has to follow the table.
3. **Update the counts** in `packages/vscode/README.md` and `packages/jetbrains/README.md`
   if they changed: attributes, node shapes, arrowheads, styles, color names and
   documentation languages.
4. **Release both editors.** Each bundles the table, so the VS Code extension and the
   JetBrains plugin both need a new version: see the two sections on releasing them
   below.

## How a release happens

npm releases are automated — you never bump a version or publish by hand:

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

## Releasing the VS Code extension

`dot-vscode` is `private` and excluded from the npm release. Its version is set by
hand:

1. In a PR, raise `version` in `packages/vscode/package.json` and add an entry to
   `packages/vscode/CHANGELOG.md`. If the bundled dot-engine changed, update its
   version in `packages/vscode/README.md`.
2. After it merges, run the **Publish VS Code Extension** workflow on `main`, or push
   a `dot-vscode-v<version>` tag. It publishes one `.vsix` to the VS Code
   Marketplace and Open VSX.

A store that already has the version is skipped and the run still succeeds, so a
green run without a new version has published nothing.

## Releasing the JetBrains plugin

`dot-jetbrains` is `private` and excluded from the npm release. The **Publish JetBrains
Plugin** workflow checks, verifies and signs the plugin, keeps the signed zip as an
artifact of the run, and publishes it to JetBrains Marketplace.

Three parts, in this order: the signing key and the secrets, once; the first version,
uploaded by hand; every later version, through the workflow.

### Secrets and the signing key

Do this before the first run. The workflow releases nothing unsigned: without the key
it stops at the step "Version, mode and secrets", before anything is built. That step
prints each secret as "set" or "not set", never a value.

1. **Make the key and its certificate**, in a folder outside any repository, with
   `openssl` as the
   [plugin signing guide](https://plugins.jetbrains.com/docs/intellij/plugin-signing.html)
   has it:

   ```sh
   # A 4096-bit RSA key, encrypted with a passphrase that openssl asks for
   openssl genpkey -aes-256-cbc -algorithm RSA -out private_encrypted.pem -pkeyopt rsa_keygen_bits:4096

   # A self-signed certificate for it, valid for a year. It asks for the passphrase
   # and for a name: "Knowvah, Inc." as the organization is enough.
   openssl req -key private_encrypted.pem -new -x509 -days 365 -out chain.crt
   ```

   The key never exists without its passphrase. The guide's third command, which
   writes an unencrypted `private.pem`, is not needed: the signer reads the encrypted
   key.

2. **Put the secrets where the workflow can read them.** It asks for them by name
   and does not care where they are kept. From the folder of step 1:

   - **Knowvah keeps them as organization secrets**, because its JetBrains plugins in
     other repositories share the one key and the one vendor token:

     ```sh
     gh secret set JETBRAINS_CERTIFICATE_CHAIN --org knowvah --repos dot-plugins < chain.crt
     gh secret set JETBRAINS_PRIVATE_KEY --org knowvah --repos dot-plugins < private_encrypted.pem

     # These two ask for the value, so it is not kept in the shell's history
     gh secret set JETBRAINS_PRIVATE_KEY_PASSWORD --org knowvah --repos dot-plugins
     gh secret set JETBRAINS_PUBLISH_TOKEN --org knowvah --repos dot-plugins
     ```

     `--repos` sets the whole list of repositories that may read a secret. If the
     organization has the secrets already, make no second key: add this repository
     to each one's list in the organization's settings (Secrets and variables,
     Actions).

   - **In a clone or fork of your own**, with your own key and your own vendor's
     token, set them on your repository. Inside the clone:

     ```sh
     gh secret set JETBRAINS_CERTIFICATE_CHAIN < chain.crt
     gh secret set JETBRAINS_PRIVATE_KEY < private_encrypted.pem
     gh secret set JETBRAINS_PRIVATE_KEY_PASSWORD
     gh secret set JETBRAINS_PUBLISH_TOKEN
     ```

   | Secret | What | Needed |
   |---|---|---|
   | `JETBRAINS_CERTIFICATE_CHAIN` | The signing certificate: the text of `chain.crt`, from its `BEGIN` line to its `END` line | Always |
   | `JETBRAINS_PRIVATE_KEY` | The private key: the text of `private_encrypted.pem`, in the same form | Always |
   | `JETBRAINS_PRIVATE_KEY_PASSWORD` | The key's passphrase | For an encrypted key. Without it signing stops with "Password is missing" |
   | `JETBRAINS_PUBLISH_TOKEN` | A token of the vendor's Marketplace account, from [plugins.jetbrains.com/author/me/tokens](https://plugins.jetbrains.com/author/me/tokens) | To publish. A "package only" run does without |

3. **Limit the GitHub environment `jetbrains-marketplace`** (Settings, Environments)
   to the branch `main` and the tags `dot-jetbrains-v*`, as the other release
   environments are limited to `main`. The workflow's job runs in it, and GitHub
   makes it, without a rule, the first time the workflow runs. It holds no secrets.

   The rule keeps the release job to `main` and its tags. It does not guard the
   secrets: any workflow of a repository on a secret's list can read it, from any
   branch that someone with write access pushes. Give write access as carefully as
   the key.

4. **Keep the two files and the passphrase** where only the vendor's owners can read
   them, the passphrase apart from the files. GitHub does not give a secret back.

The values are the files as they are, all their lines. JetBrains' guide suggests Base64
for a field that holds one line; a GitHub secret holds many, and with a Base64
certificate `signPlugin` works but `verifyPluginSignature` fails ("No certificate data
found"). JetBrains documents no OIDC route, so these are stored values; the workflow
gives each only to the step that needs it. The Gradle build takes all four from
environment variables of the same names and from nowhere else, and without them it
builds the unsigned zip as ever.

In GitHub the passphrase sits beside the key, so there it adds little. What it
protects is every other copy of the key: the file on disk and its backups.

The certificate ends after 365 days: note the date, or pass `-days` a larger number.
JetBrains' pages do not say what a changed key or certificate does to the updates of
a plugin that is already listed, so ask Marketplace support before replacing one that
has been used.

### The first version

The Marketplace does not take a new plugin from a build, so the first version is
uploaded by hand:

1. Run the workflow on `main` with "package only" ticked (the default for a run by
   hand). It publishes nothing and ends with the artifact
   `dot-jetbrains-<version>-signed`.
2. Download the artifact and unpack it once: GitHub wraps the plugin's zip in a zip
   of its own.
3. Sign in at [plugins.jetbrains.com/author/me](https://plugins.jetbrains.com/author/me),
   choose **Upload plugin** in the account menu, pick the vendor Knowvah, Inc., and
   upload the plugin's zip.
4. JetBrains approves a plugin before it is listed, by its
   [approval guidelines](https://plugins.jetbrains.com/legal/approval-guidelines).

### Later versions

The version is set by hand:

1. In a PR, raise `pluginVersion` in `packages/jetbrains/gradle.properties` (and
   `version` in `packages/jetbrains/package.json`, to keep the two alike) and add an
   entry to `packages/jetbrains/CHANGELOG.md`. The entry becomes the "What's New" text
   on the Marketplace, and the build fails without one.
2. After it merges, run the workflow on `main` with "package only" unticked, or push a
   `dot-jetbrains-v<version>` tag. A tag that does not name `pluginVersion` fails the
   run before anything is signed.

A version the Marketplace already has is reported and the run still succeeds, so a
green run without a new version has published nothing. The workflow asks the
Marketplace's public list of the plugin's versions. A version that was uploaded and is
still waiting for JetBrains' approval may not be in that list yet; a second run for it
then fails at the upload, and nothing is published twice.
