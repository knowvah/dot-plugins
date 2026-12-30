# T16: Language, token types, lexer; shared data and fixtures in the build

## Task
Define the DOT language and its token types in Kotlin, write the lexer as a mirror of the TypeScript one, and let the build see the shared data and fixtures.

## Writes
`K/lang/{DotLanguage.kt,DotTokenTypes.kt,DotLexer.kt}`, tests (`lang/DotLexerTest.kt`, `lang/SharedFixtures.kt`), `build.gradle.kts`

## Reads
`packages/language/src/{token.ts,lexer.ts}`, `packages/language/fixtures/README.md`, `https://plugins.jetbrains.com/docs/intellij/implementing-lexer.html`, [decisions.md](../decisions.md#d3-hand-written-kotlin-lexer-and-parser)

## Interface and notes
- `DotLanguage`: `Language("DOT")`. Nothing is registered in `plugin.xml` yet: the file type arrives in T18, so the plugin behaves as before until then.
- `DotLexer` extends `LexerBase`, hand-written, with the same token boundaries and type names as `lexer.ts`. One `IElementType` per type; token sets for comments, strings, keywords and white space.
- The platform restarts a lexer at any token start with state 0: keep no state beyond the position.
- `build.gradle.kts`: copy `../language/data/*.json` into the jar under `dot-language/`; give the test task the system property `dot.language.fixtures` pointing at `../language/fixtures`, and declare both folders as inputs.
- `SharedFixtures.kt` (test helper): `cases(kind)` like the TypeScript loader. Read JSON with a reader the platform ships (README, push forward).

## Acceptance criteria (write these tests first)
- Given each case in the shared `fixtures/tokens`, when the Kotlin lexer runs, then type name, start and end of every token equal the expected list.
- Given 1,000 random strings from a seeded generator, when lexed, then the tokens cover the text with no gap and nothing throws.
- Given the lexer started at the start offset of any token of a fixture, then it produces the same tokens from there on.
- Given the built plugin jar, then it holds `dot-language/dot-table.json` and `dot-language/messages.json`.

## Quality bar
The gates in [README](../README.md#quality-gates-after-every-batch-and-before-the-pr-script). One commit on `work/dot-language`: `feat(T16): ...`. Tick T16 in #137.

**Observability:** N/A. No new observable operations; an editor feature that fails logs once and shows nothing.
**Rollback:** Reversible. Revert the commit.
