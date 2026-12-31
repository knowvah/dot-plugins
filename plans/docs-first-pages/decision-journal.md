# Decision journal

| Time | Task | Decision or result | Why |
|---|---|---|---|
| 2026-12-30 | Planning | Baseline on `0a8181b`: build, typecheck, coverage (156 files, 2,856 tests, 14 skipped), `docs:build` and lizard on `docs-site` pass | |
| 2026-12-30 | Planning | The steps of Getting started and the CSS for dark mode were tried with the packages from npm, and looked at in a headless browser | D4, D5 |
| 2026-12-30 | Planning | Filed #153: the Docusaurus plugin ignores `onError: 'throw'` | Found while checking what the page may promise |
| 2026-12-30 | Planning | No `.claude/settings.autonomous.json` was written | The queue starts its sessions with its own settings |
| 2026-12-30 | Batch 1 | All tasks inline, no agents | T1 and T2 change the same files |
| 2026-12-30 | T1 | The page tells readers to use `fontcolor="#111111"`, not just "a `fontcolor`" | With `useCurrentColor`, `fontcolor=black` has no effect: dot-engine writes no `fill` for it. Seen in a drawing in dark mode. Added to #147, and to the notes for maintainers |
| 2026-12-30 | T1 | `page-facts.test.ts` calls `disposeMdItInstance()` before it makes a renderer with the plugin | VitePress keeps one renderer for each process, and `helpers/lint.ts` makes it first, without the plugin |
| 2026-12-30 | T1 | More tests than asked: the drawing equals its source, every engine is named, links to headings lead to one | VitePress does not find a link to a missing heading |
| 2026-12-30 | T1 | Tried: one word of the panel changed, and another lowest engine version in one `package.json`. One test failed each time | Acceptance criteria |
| 2026-12-30 | T2 | Tried: one package taken off the page. Two tests failed | Acceptance criterion |
| 2026-12-30 | T2 | "View on GitHub" and "See examples" left the start page | Both are in the navigation, and three buttons fit on a phone |
| 2026-12-30 | T3 | Followed the steps from the page's own blocks: Node 26.3.1, vitepress 1.6.4, plugin 4.10.0, dot-engine 2.24.2. Build and dev server work, the page has the drawing | |
| 2026-12-30 | T3 | Tried there: engines in small and capital letters, braces, `no-render`, `gv`, `DOT`, `graphviz`, `build`, a broken graph, an unknown engine, `onError`, `timeout` of 1 and of 10000, `useCurrentColor` with the CSS. All as the page says | |
| 2026-12-30 | T3 | All eight npm commands exit 0. The Node entry points of seven packages load; React, the web component, dot-explorer and its worker bundle with esbuild. The command for VS Code was not run: it would change the editor on this machine | |
| 2026-12-30 | T3 | dot-explorer is about 480 KB compressed, not 310 KB as in the facts and its README. Filed #154 | The worker grew from 92 to 221 KB with dot-engine 2.20.0 |
| 2026-12-30 | T3 | Filed #155: the panel after a timeout shows the path of Node on the build machine. The page warns about it | Readers would publish it |
| 2026-12-30 | T3 | The page says that an editor may mark `defineConfig` as a type error (#148) | Seen with `tsc --strict` on the page's own file |
| 2026-12-30 | T3 | Samples with an option are on several lines | In one line, the option was outside the box at 1280 pixels |
| 2026-12-30 | T3 | Looked at the three pages in light and dark mode at 1280 and 390 pixels: nothing wider than the window, no errors in the console, no control without a name | |
| 2026-12-30 | T3 | All links to other sites answer 200 | |
| 2026-12-30 | T3 | #140: "Examples", "Content" and "Site" checked. Does not apply: live samples with a way back (none on these pages), tooltips (not mentioned), `metaChunk` (already on), size for GitHub Pages (four small pages) | |
| 2026-12-30 | Gates | First run: lizard warned about a function of 110 lines in `page-facts.test.ts`. The cause is a regular expression with three quotes, after which lizard joins functions. Written without the last quote | Not a long function; the limit stays |
| 2026-12-30 | Gates | On the finished tree: build, typecheck, coverage (157 files, 2,902 tests, 14 skipped), lizard and `docs:build` pass. `i18n.ts` and `locale.ts` have 100% coverage. Changed files: `docs-site/` and this folder only. The Gradle gate does not apply | |
| 2026-12-30 | Review | Tried with Eleventy 2.0.1: it cannot load the plugin, although `peerDependencies` allows it. The page now asks for Eleventy 3 | Its configuration is loaded with `require`, and the package has no entry for that |
| 2026-12-30 | Review | The page describes version 1.9.0 of the extension for VS Code | Open VSX and the Marketplace have that version; completion and checks come with 1.10.0. The notes for maintainers say what to add then |
| 2026-12-30 | Review | `npm audit` after the steps of Getting started: 1 critical, 2 moderate, all from the Vite of VitePress 1.6.4. The page warns about its development server | No version of VitePress 1 corrects it |
| 2026-12-30 | Review | The lint of the translations looks for fixed anchors. This adds `translation-lint.test.ts` and two fixtures to the files of the mission | The anchors have to stay in translations, and nothing checked it |
| 2026-12-30 | Review | Left as it is: that `onError: 'throw'` gives no line. With VitePress, the build names the file, and dot-engine the line | Tried |
| 2026-12-30 | Review | Not changed: two sentences in the READMEs of `packages/vitepress` and `packages/eleventy` | Nothing below `packages/` belongs to this mission |
| 2026-12-30 | Gates | After the review: build, typecheck, coverage (157 files, 2,904 tests, 14 skipped), lizard and `docs:build` pass. Both pages looked at again in light and dark mode at 1280 and 390 pixels | |
