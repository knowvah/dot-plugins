# T6 Translation lint

Issue #114.

## Task

What a test can check of a translation without knowing the language. Port dot-engine's `test/helpers/docs.ts` and
`test/docs/translation-lint.test.ts`, with its fixtures. It runs in `pnpm coverage`, so CI runs it.

The checks, per page of each registered language:

1. The same code blocks, in the same order, byte for byte.
2. Links inside the site start with the language's prefix, or go to a file in `public/`.
3. `sourceHash` is there and is 64 hexadecimal digits.
4. As many component tags as the English page. There is no component tag for authors yet, so take the list of tags as a
   constant that is empty today, and test the check with a fixture tag.
5. A page with a live sample that names one of its controls uses the word that the control shows in that language.
   In dot-engine this looks for `<Playground>`; here the page has a `dot sample` block.
6. No `<!--@include:` is left.

## Read

`../dot-engine`: the two files above, `test/docs/fixtures/lint/`.

## Acceptance criteria

- Given the fixture language, then each planted mistake is reported once, with its file, and the clean page not at all.
- Given a block fenced with four backticks that contains three, then it counts as one block.
- Given the languages registered on the site, then the test runs once per page and check. Today that is none, and the
  test still says how many languages it read.

## Quality bar, observability, rollback

The README's gates. Observability: N/A, no new observable operations. Rollback: reversible.
