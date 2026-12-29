# T3: Generated resources in the plugin

## Task
Make Gradle run the web build, and put what it generates into the plugin: page scripts and notices in the jar, the
TextMate bundle as a real folder beside it.

## Writes
`packages/jetbrains/{esbuild.config.mjs,build.gradle.kts}`,
`packages/jetbrains/scripts/{textmate-bundle.mjs,textmate-bundle.test.ts}`

## Reads
`packages/vscode/esbuild.config.mjs`, `packages/vscode/build/notices.ts`, `packages/vscode/package.json`
(contributes), [decisions.md](../decisions.md) D3, D7 and "Facts checked"

## Interface and notes
- Gradle task `webBundle` (an `Exec` of `pnpm run build` in this folder; inputs `src/web`, `scripts`,
  `esbuild.config.mjs`, `package.json`; output `build/generated/web`). `processResources` depends on it;
  `build/generated/web` is a resource folder. It must fail with a clear message if pnpm or the workspace `dist`
  folders are missing.
- esbuild also writes `build/generated/web/THIRD_PARTY_NOTICES.txt` with `bundledPackages` and `formatNotices`
  imported from `../vscode/build/notices.ts` (read only; if it cannot be imported as it is, stop: README stop 1).
- `@knowvah/dot-core`'s main entry imports `node:child_process`, `node:module` and `node:url` for a code path the
  pages never take. Replace those three with an empty module in the browser bundles (an esbuild plugin or `alias`). Do
  not change `packages/core`.
- `scripts/textmate-bundle.mjs` writes `build/generated/textmate/dot/`: `package.json` with `contributes.languages`
  (id `dot`, extensions `.dot` `.gv`, the configuration file) and `contributes.grammars` (scope `source.dot`), plus
  byte copies of `packages/vscode/syntaxes/dot.tmLanguage.json` and `language-configuration.json`. Keep it a pure
  function plus a thin writer, so the test needs no disk.
- `prepareSandbox` (and so the zip) copies that folder to `<plugin folder>/bundles/dot`. The jar must not be its only
  home: the TextMate API takes a `Path`.

## Acceptance criteria (write these tests first)
- Given a built workspace, when `./gradlew buildPlugin` runs, then the jar in the zip has `/web/preview.js`,
  `/web/explorer.js`, `/web/markdown.js` and `/THIRD_PARTY_NOTICES.txt`, and the zip has
  `bundles/dot/syntaxes/dot.tmLanguage.json` byte-equal to the VS Code file.
- Given a bundled package whose licence is not MIT, ISC or EPL-2.0, when the web build runs, then it fails and names
  the package (already tested in `packages/vscode/build/notices.test.ts`; here, test that the build calls it).
- Given the generated `bundles/dot/package.json`, when read, then it declares language `dot` for `.dot` and `.gv` with
  scope `source.dot`.
- Given nothing changed, when `./gradlew buildPlugin` runs twice, then `webBundle` is up to date the second time.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-each-push). One commit on `work/jetbrains`: `feat(T3): ...`.

**Observability:** N/A: build only.
**Rollback:** Reversible. Revert the commit.
