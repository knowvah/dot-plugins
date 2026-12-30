# T11 Maintainers' notes, and a look at the result

Issue #114.

## Task

**`docs-site/.vitepress/README.md`** (in that folder VitePress does not publish it):

- how to add a page, the three kinds of block, and that a new English page makes every registered language incomplete;
- how to add a language: pages first, the module last, `sourceHash`, the lint, the out-of-date report;
- what was copied from dot-engine, from which commit, under which licence, and what differs, so that it can be compared
  again;
- the theme: how it is locked, and the command that updates it (T1), in two lines.

**`CONTRIBUTING.md`**: a short section on the site: how to build and preview it, that it works without access to the
theme and then looks plain, and that it is not released. **`README.md`**: one line that names the folder. No link to
dot-plugins.knowvah.com yet, since it does not exist; #126 adds that.

**The look at the result.** Serve `dist` on a local port and open both pages with the headless Chromium of
`packages/explorer`'s Playwright, from a script under `$TMPDIR` that is not committed. Never a visible window. Stop the
server by its process id.

## Acceptance criteria

- Given each page in light and in dark mode, at 1280 and at 390 pixels, then the browser reports no error, nothing is
  wider than the screen, the build-time drawing is readable against the background, and the live sample shows a drawing.
  Look at the screenshots; do not only take them.
- Given a changed text in the live sample, then the drawing changes; given a broken one, the error shows; Reset works.
- Given the home page, then the theme's colours are there.
- Given each command in the notes, then it was run and does what the notes say.
- Given the final commit, then `git diff --stat <base>` lists no file of a published package.

Log the results in the journal, screenshots described in words. Then squash as the README says. In the final message,
repeat the README's "For the maintainer" and say that the Docs workflow itself has never run.

## Quality bar, observability, rollback

All gates of the README on the finished branch. Observability: N/A. Rollback: reversible.
