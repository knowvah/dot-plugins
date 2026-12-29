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

`dot-jetbrains` is `private` and excluded from the npm release. Its version is set by
hand:

1. In a PR, raise `pluginVersion` in `packages/jetbrains/gradle.properties` (and
   `version` in `packages/jetbrains/package.json`, to keep the two alike) and add an
   entry to `packages/jetbrains/CHANGELOG.md`. The entry becomes the "What's New" text
   on the Marketplace, and the build fails without one.
2. After it merges, run the **Publish JetBrains Plugin** workflow on `main` with
   "package only" unticked, or push a `dot-jetbrains-v<version>` tag. It checks,
   verifies and signs the plugin, keeps the signed zip as an artifact of the run, and
   publishes it to JetBrains Marketplace. A tag that does not name `pluginVersion`
   fails the run before anything is signed.

A version the Marketplace already has is reported and the run still succeeds, so a
green run without a new version has published nothing. The workflow asks the
Marketplace's public list of the plugin's versions. A version that was uploaded and is
still waiting for JetBrains' approval may not be in that list yet; a second run for it
then fails at the upload, and nothing is published twice.

**The first version is uploaded by hand.** The Marketplace does not take a new plugin
from a build:

1. Run the workflow with "package only" ticked (the default for a run by hand). It
   publishes nothing and ends with the artifact `dot-jetbrains-<version>-signed`.
2. Download the artifact and unpack it once: GitHub wraps the plugin's zip in a zip
   of its own.
3. Sign in at [plugins.jetbrains.com/author/me](https://plugins.jetbrains.com/author/me),
   choose **Upload plugin** in the account menu, pick the vendor Knowvah, Inc., and
   upload the plugin's zip.
4. JetBrains approves a plugin before it is listed, by its
   [approval guidelines](https://plugins.jetbrains.com/legal/approval-guidelines).
   Later versions go through the workflow.

### Secrets and the signing key

The workflow runs in the GitHub environment `jetbrains-marketplace`, which holds four
secrets. JetBrains documents no OIDC route, so these are stored values; each is given
only to the step that needs it, and the log says only whether each is set.

| Secret | What |
|---|---|
| `CERTIFICATE_CHAIN` | The signing certificate: the text of `chain.crt`, from its `BEGIN` line to its `END` line |
| `PRIVATE_KEY` | The private key: the text of `private.pem`, in the same form |
| `PRIVATE_KEY_PASSWORD` | The key's password. Leave it out for a key without one, such as `private.pem` below |
| `PUBLISH_TOKEN` | A token of the vendor's Marketplace account, from [plugins.jetbrains.com/author/me/tokens](https://plugins.jetbrains.com/author/me/tokens) |

Paste the two files as they are, all their lines. JetBrains' guide suggests Base64
for a field that holds one line; a GitHub secret holds many, and with a Base64
certificate `signPlugin` works but `verifyPluginSignature` fails ("No certificate data
found"). The Gradle build takes all four values from the environment and from nowhere
else, and without them it builds the unsigned zip as ever.

The key was made with `openssl`, as the
[plugin signing guide](https://plugins.jetbrains.com/docs/intellij/plugin-signing.html)
has it. To make a new one:

```sh
# 1. A 4096-bit RSA key, encrypted with a password that openssl asks for
openssl genpkey -aes-256-cbc -algorithm RSA -out private_encrypted.pem -pkeyopt rsa_keygen_bits:4096

# 2. The same key in the form the signer reads
openssl rsa -in private_encrypted.pem -out private.pem

# 3. A self-signed certificate for it, valid for a year
openssl req -key private.pem -new -x509 -days 365 -out chain.crt
```

Make them in a folder outside any repository, put `private.pem` and `chain.crt` into
the two secrets, and keep the files where only the vendor's owners can read them.
The certificate above ends after 365 days: note the date, or pass `-days` a larger
number. JetBrains' pages do not say what a changed key or certificate does to the
updates of a plugin that is already listed, so ask Marketplace support before
replacing one that has been used.
