# Decisions

Approved by Scott on 2026-12-29. D4 was revised that day, after dot-engine's documentation shipped.

| ID | Decision |
|---|---|
| D1 | Two native implementations, TypeScript and Kotlin, held together by one table and shared fixtures. No language server |
| D2 | A new private workspace package, `packages/language` (`@knowvah/dot-language`) |
| D3 | The Kotlin lexer and parser are written by hand and mirror the TypeScript rule for rule |
| D4 | The attribute table is generated from dot-engine's feature catalogue at a pinned commit |
| D5 | JetBrains highlighting is native; TextMate is removed |
| D6 | Fixed levels per check; one JetBrains inspection per check; two VS Code settings |
| D7 | Node identity: `a` and `"a"` are one node |
| D8 | What "the same in both editors" means, per feature |
| D9 | The documentation site for the published packages is a separate brief (epic #113) |

## D1: two implementations, no language server

- **Why:** the JetBrains LSP API is missing from IntelliJ IDEA's open-source builds and from Android Studio, and a
  TypeScript server needs Node on the user's machine. The plugin's promise is that nothing else is installed.
- **Rejected:** a language server for both; running the TypeScript in the IDE's embedded browser (no editor
  integration there).
- **Consequence:** every rule exists twice. The fixtures in `packages/language/fixtures` are the guard: both test
  suites must pass the same files.
- A TypeScript test checks that where the new parser reports a syntax error, dot-engine reports one too.

## D2: `packages/language`

Private (`"private": true`), not published, not in the release-please files. Built and consumed the way
`packages/markdown-it` is. VS Code bundles it. JetBrains reads only its `data/` and `fixtures/` folders.

## D3: hand-written Kotlin lexer and parser

`PsiBuilder`, no Grammar-Kit, no JFlex, no new build dependency. The standalone Grammar-Kit Gradle plugin was
archived on 2026-08-10, and a generated parser would not mirror the TypeScript one.

## D4: the table comes from dot-engine's catalogue

- **Source:** `docs-site/.vitepress/catalog/{attribute,type,shape,arrow,style,color,engine}.json` in the public
  repo `knowvah/dot-engine`, at commit `b64c891572fdf86d4daef6de69d13715a1d710ee` (its `main` on 2026-12-29, when
  all translations of the docs went live; first pinned at `beb7044`, the merge of its pull request 510, then at
  `6a4ef43` for Spanish). The catalogue is read
  from the engine's code and marks several graphviz.org pages as wrong.
- **Links:** `https://dot-engine.knowvah.com/docs/<topic>#<anchor>`. The anchor is the name in lower case with each
  run of characters outside `a-z0-9_` replaced by `-`; a type gets the prefix `type-`. On 2026-12-29 all 409 links
  built this way found their anchor on the live site.
- **Languages (revised 2026-12-29, during T2, on Scott's word):** dot-engine's docs are being translated, one
  language at a time, under `/<locale>/docs/`. The generator lists in `docsLocales` the locales that have every
  page the table links to, at the pinned commit; an editor links to its own language when it is listed, and to
  English otherwise. At `beb7044` no locale had the docs, and the list was empty. At `6a4ef43` Spanish has all 58
  pages, so the list is `["es"]`: all 187 links of the table found their page and their anchor under `/es/docs/` on
  the live site that day. At `b64c891` 23 locales have all 58 pages (`cs`, `da`, `de`, `es`, `et`, `fi`, `fr`,
  `hu`, `is`, `it`, `ja`, `ko`, `nl`, `no`, `pl`, `pt-br`, `ro`, `ru`, `sk`, `sv`, `tr`, `zh-cn`, `zh-tw`), and all
  187 links found their page and their anchor in each of them on the live site. Anchors are built from the name,
  so they are the same in every language. A further language needs the pin moved and the table generated again.
  An editor set to Norwegian Bokmal (`nb`) gets the English page: the docs call their Norwegian `no`, and the rule
  compares tags only.
- **Colour values:** the catalogue has names without RGB values. Those come from Graphviz's
  `lib/common/color_names` and `lib/common/svgcolor_names` at a pinned tag; a test checks the names against the
  catalogue's `x11` (679) and `svg` (147) lists.
- **Hover:** facts from the catalogue, no prose description: where the attribute applies, its values or type, its
  default, the engines that use it, dot-engine's status note, the link.
- **Licence:** the generated table is EPL-2.0 and says so, with its sources. Both editors' notices name it.
- **Rejected:** scraping the Graphviz website's attribute pages and hand-writing the value lists (the plan before
  the catalogue was found).
- Brewer scheme colours are not in the table. Colours are not checked when a file sets `colorscheme`.

## D5: native highlighting in JetBrains

A real `Language`, file type, lexer-based highlighter and a Color Scheme page. Colours follow the IDE theme and no
longer match VS Code; the change log says so. The optional dependency on the TextMate plugin, the bundle provider
and the build step that made the bundle are removed, in one task (T18), so no commit is without highlighting. VS
Code keeps its TextMate grammar.

## D6: levels and switches

| Check | Code | Level | VS Code | JetBrains |
|---|---|---|---|---|
| Syntax error | `syntax` | error | Error | Error, from the parser |
| Wrong edge operator | `edge-operator` | error | Error | Error |
| Invalid value | `invalid-value` | warning | Warning | Warning |
| Invalid colour | `invalid-color` | warning | Warning | Warning |
| Unknown attribute | `unknown-attribute` | hint | Information | Weak warning |
| Attribute on the wrong element | `misplaced-attribute` | hint | Information | Weak warning |

VS Code: `dot.validate.enabled` (default true) turns all of them off; `dot.validate.unknownAttributes` (default
true) turns off the unknown-attribute check. JetBrains: five inspections, each can be turned off; syntax errors
cannot.

## D7: node identity

`a` and `"a"` are the same node. Names are case-sensitive. A node is known file-wide, across subgraphs. A port
(`a:n`) is not part of the name. Rename writes quotes when the new name needs them. HTML-like names are left alone.

## D8: what parity means

| Feature | Compared |
|---|---|
| Own checks | Code, level, exact range, exact message, the fix |
| Syntax errors | Whether there is one, and where the first starts |
| Completion | The set of suggestions at a marked cursor |
| Outline and folds | The same structure |
| Node navigation and rename | The same ranges, the same text after rename |
| Hover | The same facts and link (markup may differ) |
| Colours | The same ranges and RGBA values, the same text written by the picker |

## D9: the documentation site is a separate brief

Epic #113 and its sub-issues. This brief updates the two package READMEs, the change logs and the root README only.

## Operational answers

- **How we know it works:** the shared fixtures pass in both editors; the engine-agreement test; the JetBrains
  smoke run and the VS Code real-editor suite each check highlighting or diagnostics, one check and completion. A
  provider that fails is logged and never breaks typing.
- **Rollback:** Reversible. Revert the PRs. Nothing is stored and no setting is removed.
- **Size and speed:** checks run 200 ms after typing stops. Target: a 500,000-byte file parsed and checked in under
  150 ms on Scott's machine; the test asserts a looser bound and the measured number is journaled. Above 2,500,000
  bytes VS Code providers return nothing; JetBrains has its own limit (read and journaled in T27).
- **Likely problems:** a valid file marked as an error (guard: the agreement test and the valid fixtures); a custom
  attribute flagged (hint level, and a setting or inspection to turn it off); slow typing in big files (the limit
  and the speed test); another DOT plugin owning `.dot` in JetBrains (documented in the README).
- **Compatibility:** no setting removed; two VS Code settings added; the `engine:` warning stays; minimum IDE
  2026.2 and the VS Code minimum unchanged.
