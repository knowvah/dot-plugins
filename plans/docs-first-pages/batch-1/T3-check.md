# T3 Follow the steps, look at the site, notes

Issue #115.

## Task

1. **Follow Getting started literally** in a new folder below `$TMPDIR`, with the packages from npm and Node 26: copy
   each block from the page. Then build it, and check the HTML for the drawing. In the same project try the other
   claims that can be seen there: an engine in the fence, `no-render`, a broken graph, `onError: 'throw'`, `timeout`,
   and `useCurrentColor` with the CSS.
2. **Run every install command** of "Choose a plugin" in new folders, all at the same time. Import each package's entry
   point once in Node, or bundle it with esbuild if it is for the browser.
3. **Look at the built site** (`docs:build`, then a headless Chromium of the `playwright` in `packages/explorer`; never
   a window): both pages and the start page, in light and dark mode, at 1280 and at 390 pixels. Nothing may be wider
   than the screen. The panel and the drawings are readable in both modes.
4. **Check the links** to other sites once with `curl`: 200. npmjs.com answers 403 to programs; that is not a dead link.
5. **Go through issue #140**, the parts "Examples", "Content" and "Site". Log what does not apply.
6. **`docs-site/.vitepress/README.md`:** say where the plugin pages go (`/plugins/<name>`), that a new one replaces its
   link in "Choose a plugin", which anchors they link to instead of explaining the same again, and that the CSS on the
   page and in `custom.css` goes when #147 is fixed.
7. Correct the pages where a step shows that they are wrong.

The scripts of these checks stay in `$TMPDIR`. Stop a server by its process id.

## Write-set

`docs-site/.vitepress/README.md`, and the files of T1 and T2 for corrections

## Acceptance criteria

- Given an empty folder and the text of Getting started only, then its commands give a page with a drawing, and the
  journal has the versions used.
- Given each install command on "Choose a plugin", then it exits 0 and the package can be loaded.
- Given both pages at 390 pixels, then `document.documentElement.scrollWidth` is not larger than the window.
- Given the README's gates, then all pass on the finished tree.

## Quality bar, observability, rollback

The README's gates. Observability: N/A, no new observable operations. Rollback: reversible, by a revert.
