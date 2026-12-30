# Batch 1: Language package: text

Issue #134. PR 1, branch `feature/dot-language-core`. Work on `work/dot-language`.

`packages/language` reads any DOT text into tokens and a tree without ever failing, and knows every attribute. Nothing a user sees changes yet.

| ID | Description | Agent | Writes | Depends On | Done |
|---|---|---|---|---|---|
| T1 | [Package, fixture loader, messages file](T1-package.md) | inline | `packages/language/{package.json,tsconfig.json,tsconfig.build.json,tsup.config.ts,README.md}`, `packages/language/src/{index.ts,messages.ts,messages.test.ts}`, `packages/language/data/messages.json`, `packages/language/test/helpers/{fixtures.ts,fixtures.test.ts}`, `packages/language/fixtures/README.md`, `pnpm-lock.yaml` | - | [x] |
| T2 | [Table generator and the generated table](T2-table.md) | inline | `packages/language/scripts/{generate-table.mjs,build-table.mjs,build-table.test.ts}`, `packages/language/data/dot-table.json`, `packages/language/src/{table.ts,table.test.ts,index.ts}` | T1 | [x] |
| T3 | [Lexer](T3-lexer.md) | inline | `packages/language/src/{token.ts,lexer.ts,lexer.test.ts,index.ts}`, `packages/language/fixtures/tokens/*`, `packages/language/fixtures/README.md` | T1 | [x] |
| T4 | [Tolerant parser, checked against dot-engine](T4-parser.md) | inline | `packages/language/src/{tree.ts,parser.ts,parser.test.ts,engine-agreement.test.ts,index.ts}`, `packages/language/fixtures/syntax/*`, `packages/language/package.json`, `pnpm-lock.yaml` | T3 | [x] |
| T5 | [Model: graph kind, attribute sites, node names](T5-model.md) | inline | `packages/language/src/{model.ts,model.test.ts,ids.ts,ids.test.ts,index.ts}` | T2, T4 | [x] |

The tasks run in the order of the table. Several write the same shared file (`src/index.ts`, `register.ts`, `plugin.xml`): never run two at once.

**After the batch:** Run the gates. Tick T1-T5 in #134. No PR yet: PR 1 also holds batch 2.
