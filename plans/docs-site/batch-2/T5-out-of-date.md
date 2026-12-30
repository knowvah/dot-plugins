# T5 Out-of-date report and banner

Issue #114.

## Task

A translated page records `sourceHash`, the SHA-256 of its English page, in its front matter. When the English page
changes, the build passes and the translated page says so in a banner.

- `source-hash.ts`: hash, reading `sourceHash`, and the English page of a translated one.
- `scripts/i18n-hash.mts <English page>`: prints the hash, for translators.
- `scripts/i18n-status.mts`: per language, the pages that are missing, out of date, without a hash, or without an
  English page. Always exits 0. With `--write-hashes` it writes `.vitepress/i18n-hashes.json` (ignored by git) as
  `{ "es/examples.md": "/examples" }`, out-of-date pages only, and prints nothing.
- `theme/StaleBanner.vue`: reads that file with `import.meta.glob`, so that a missing file does no harm.
- Scripts in `docs-site/package.json`: `docs:i18n-status`, `docs:i18n-hash`.

## Read

`../dot-engine`: `scripts/{i18n-hash,docs-i18n-status}.mjs`, `docs-site/.vitepress/theme/StaleBanner.vue`,
`test/docs/i18n-status.test.ts`, `test/docs/fixtures/status/`.

## Interface out

`parseSourceHash(markdown): string | undefined` and `hashSource(path): string` for T6; `--write-hashes` for T9.

## Acceptance criteria

- Given fixtures with a current, an out-of-date, an unmarked and an orphaned page, then each is reported as that.
- Given a change to an English page in a temporary copy, then its translation becomes out of date.
- Given `--write-hashes`, then the file holds only the out-of-date pages, and `index.md` maps to `/` or `/folder/`.
- Given a page in that file, then the banner shows both texts and a link to the English page; on another page nothing.
- Given no languages, as today, then the report says so and exits 0.

## Quality bar, observability, rollback

The README's gates. Observability: `docs:i18n-status` is the report. Rollback: reversible.
