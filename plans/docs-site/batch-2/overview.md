# Batch 2: languages

The language setup of dot-engine's `docs-site/`, ready for #125. No language is registered, so the tests use fixtures.

**Source to copy from** (read only): the sibling checkout `../dot-engine` at commit `5b8942fc`. If it has moved on, read
the files with `git -C ../dot-engine show 5b8942fc:<path>`. A copied file keeps its SPDX line
([D8](../decisions.md#d8-licence-of-the-copied-files)).

**Left out everywhere:** `pending` pages, the gallery ("goldens"), the catalogue, reports, and pages that include a file
from elsewhere. Here every English page is translated, so there is no list of exclusions either.

| ID | Description | Agent | Writes | Depends on | Done |
|---|---|---|---|---|---|
| [T3](T3-registry.md) | Registry of languages, complete or absent | inline | `docs-site/.vitepress/{pages.ts,i18n.ts,locale.ts}`, `docs-site/.vitepress/theme/strings.ts`, `docs-site/test/i18n.test.ts`, `docs-site/test/fixtures/site/**` | T1 | [x] |
| [T4](T4-vitepress-texts.md) | VitePress's own texts | inline | `docs-site/.vitepress/{theme-words.ts,theme-markdown.ts}`, `docs-site/test/theme-words.test.ts` | T3 | [x] |
| [T5](T5-out-of-date.md) | Out-of-date report and banner | inline | `docs-site/.vitepress/source-hash.ts`, `docs-site/scripts/{i18n-hash,i18n-status}.mts`, `docs-site/.vitepress/theme/StaleBanner.vue`, `docs-site/test/{i18n-status,stale-banner}.test.ts`, `docs-site/test/fixtures/status/**`, `docs-site/package.json` (scripts) | T3 | [x] |
| [T6](T6-lint.md) | Translation lint | inline | `docs-site/test/helpers/lint.ts`, `docs-site/test/translation-lint.test.ts`, `docs-site/test/fixtures/lint/**` | T3, T5 | [x] |
