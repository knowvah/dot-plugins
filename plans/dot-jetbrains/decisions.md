# Decisions

All approved by Scott on 2026-12-28. Do not reopen them; if one proves wrong, stop (README, stop 4).

| # | Decision | Why |
|---|---|---|
| D1 | Everything JavaScript runs in the IDE's embedded browser (JCEF): preview renders and explorer layouts in blob workers that can be ended. No Node, no JavaScript engine on the JVM | A JetBrains IDE has no Node. The trial showed Node-level speed and a 3,760 MB heap against VS Code's 4 GB cap |
| D2 | Pages are served by a request handler at a fixed `https://` origin with a content-policy header. Bytes by `fetch`; page to Kotlin by `JBCefJSQuery` JSON; Kotlin to page by `executeJavaScript` | The trial proved all three. Inlining everything into one HTML string gives no origin, no policy header and no way to fetch bytes |
| D3 | Highlighting through a TextMate bundle built from `packages/vscode/syntaxes/dot.tmLanguage.json` and `language-configuration.json`. The TextMate dependency is **optional** | Identical colours, commenting and pairs; nothing to keep in step. Optional, so the plugin loads without it |
| D4 | Preview is a split editor (`TextEditorWithPreview`). Files of 500,000 bytes or more open with the editor only | The IDE's convention (Markdown, the PlantUML plugin). A large file must not start a 60 s render on open |
| D5 | The explorer is an editor tab per file, on a light virtual file, with its browser kept alive while hidden | The nearest thing to VS Code's panel; parsing a large file again on each tab switch would take seconds |
| D6 | Markdown through `org.intellij.markdown.browserPreviewExtensionProvider` and a script in the preview's page. The Markdown dependency is **optional** | The only route: the other extension point is `@ApiStatus.Internal`, which the verifier flags, and has no browser to render in. This one is `@ApiStatus.Obsolete` with no replacement named |
| D7 | Gradle runs the pnpm build. Nothing generated is committed | The explorer, core and engine change often; each change would commit about 5 MB of minified code |
| D8 | Oldest IDE: 2026.2 (`sinceBuild` 262), no `untilBuild` | What can be built, run and verified here. Earlier lines draw JCEF in a window, untested with WebGL |
| D9 | The engine rules are ported to Kotlin. One JSON table of cases is read by Kotlin tests and by a vitest that runs `packages/vscode/src/preview.ts` | Kotlin needs them for the warning and the toolbar; the table stops the two from drifting, with `packages/vscode` untouched |
| D10 | Kotlin: JUnit plus light platform tests; Kover at 90% lines outside the thin Swing and JCEF classes. TypeScript: vitest under the repo's thresholds. A smoke run in a real IDE. CI: unit tests, build and verifier required; the smoke run is tried under xvfb and kept local if software WebGL2 cannot run it | Scott's 90% rule; the pages cannot be trusted without a real IDE |
| D11 | Plugin id `com.knowvah.dot`; name "DOT Preview and Explorer"; version 1.0.0 set by hand in `gradle.properties`; tags `dot-jetbrains-v<version>` | The name is free on the Marketplace and within its rules (30 characters; no "Plugin", "IntelliJ", "JetBrains") |
| D12 | `publish-jetbrains.yml` on a `jetbrains-marketplace` environment: verify, sign, publish, skip a version the store has. A package-only mode builds the signed zip for the first upload, which Scott does by hand | JetBrains requires a manual first upload and documents no OIDC option |

**IRREVERSIBLE, acknowledged by Scott 2026-12-28:** the plugin id `com.knowvah.dot` is fixed at the first upload.
Everything else is reversible: publish a higher version, or hide one.

## Operational answers

- **Log:** the IDE's log, one category (`#com.knowvah.dot`), plain one-line messages as in the VS Code extension's
  channel. This departs from the structured-JSON rule and follows the existing code. Never file contents. Lines are
  in [parity.md](parity.md#wording-to-keep).
- **Targets:** `docs/dot-explorer/design.md#targets` (4elt first view within 2 s at 60 fps; world within 8 s at 30 fps
  or more). The smoke run fails if one is missed.
- **Failures:** no JCEF: a one-line explanation in place of the preview or explorer, editing still works. Extension
  point removed: only that feature is lost. Layout out of memory: the page's process ends, the VS Code message shows,
  the page is loaded again. No WebGL2: the explorer says so.
- **Stored state** (key names are a contract from 1.0.0): `defaultEngine`, `renderTimeoutSeconds`, `useCurrentColor`,
  `explorerControlsCorner` (IDE-wide); the remembered engines (project workspace file, file URL to engine).
- **Listing:** vendor "Knowvah, Inc.", `scott@knowvah.com` (public on the vendor profile), `https://knowvah.com`.
  Vendor profile: https://plugins.jetbrains.com/vendor/knowvah-inc. MIT, with the engine and grammar under EPL-2.0.
  No network, no telemetry.

## The JCEF trial (2026-12-28)

IntelliJ IDEA 2026.3 (IU-263.9005.84, JCEF on Chromium 150), Apple M2 Max, 120 Hz display. Two passes. Source and raw
results: [spike/](spike/).

| Check | Result |
|---|---|
| WebGL2 | Yes, on the GPU (ANGLE Metal), no performance caveat |
| Content policy as a response header | No violations; blob workers start |
| Rendering mode | Always off-screen: 2026.3 runs JCEF out of process and ignores a request for a windowed browser |
| `4elt.gv` (15,606 nodes) | bytes in 8-13 ms, open 0.52-0.95 s, 118.6-118.9 fps, slowest 1% of frames 8.5 ms |
| `world.gv` (148,201 nodes) | bytes in 56-58 ms, open 2.9-3.0 s, 117.9-118 fps, slowest 1% 16.7 ms |
| Stack depth, plain frames | Worker 5,303; page 10,300; Node 25 main thread 10,302 |
| Layout in a blob worker | sfdp, 1,000 nodes: 0.59 s (Node 0.60). dot chain of 5,000: 1.3 s (1.0); 20,000: 6.2 s (5.3); 50,000: 23.8 s (27.2) |
| Memory | 5 GB of buffers in a worker. Heap limit 3,760 MB. About 125 million small objects, then the page's process ends and `onRenderProcessTerminated` reports `TS_PROCESS_CRASHED` |
| `JBCefJSQuery` | Took a 5 MB string. Strings only |

`dot` on a random graph of 1,000 nodes and 1,500 edges passed 2 minutes in the worker and 4 minutes in Node: the
engine, not JCEF. Do not use it as a test.

## Facts checked in the installed IDE (build 263)

- **TextMate:** extension point `com.intellij.textmate.bundleProvider`, interface
  `org.jetbrains.plugins.textmate.api.TextMateBundleProvider` with `getBundles(): List<PluginBundle>`;
  `PluginBundle(name: String, path: java.nio.file.Path)`. Plugin id `org.jetbrains.plugins.textmate`. Bundles are
  VS Code style folders (`package.json` with `contributes.languages` and `grammars`). **The path must be a real
  folder**, so the bundle ships in the plugin's folder, not inside its jar. TextMate files have language id `textmate`,
  with its own commenter and brace matcher. The IDE bundles no DOT grammar.
- **Markdown:** `org.intellij.markdown.browserPreviewExtensionProvider`
  (`MarkdownBrowserPreviewExtension.Provider`, `@ApiStatus.Obsolete`). The default fence generator writes
  `<code class="language-<info string, words joined by ->">` (read in `DefaultCodeFenceGeneratingProvider.kt` at tag
  `idea/263.8311.190`; the lexer was not read, so T15 checks it first). `MarkdownHtmlPanel.getBrowserPipe()` is
  `@ApiStatus.Experimental` and may return null. A Compose preview exists behind a registry key that is off.
- **JCEF:** `com.intellij.modules.jcef` must be declared; Gradle needs `bundledModule("intellij.platform.ui.jcef")` and
  `bundledModule("intellij.libraries.jcef")`. The browser process is started with `--disable-site-isolation-trials`,
  so two pages may share a process: do not count on a crash touching one page only.
- **Marketplace:** other DOT plugins exist (DOT Language, Dot Base, DOT Studio, Graphviz DOT Pro, Graphlume,
  Graphwalk). `docs/dot-explorer/roadmap.md` says none does; T26 corrects it.
