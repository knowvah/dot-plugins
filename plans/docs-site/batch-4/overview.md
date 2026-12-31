# Batch 4: site and deployment

The parts put together: two pages, the workflow, the maintainers' notes.

| ID | Description | Agent | Writes | Depends on | Done |
|---|---|---|---|---|---|
| [T9](T9-site.md) | Configuration, look, two pages | inline | `docs-site/.vitepress/config.ts`, `docs-site/.vitepress/theme/{index.ts,custom.css,plain.css}`, `docs-site/pages/{index,examples}.md`, `docs-site/test/{config,pages}.test.ts`, `docs-site/test/helpers/**`, `docs-site/.vitepress/sample-words.ts`, `docs-site/package.json` (scripts) | T2, T4, T5, T8 | [x] |
| [T10](T10-workflow.md) | Build on pull requests, deploy from `main` | inline | `.github/workflows/docs.yml`, `docs-site/test/workflow.test.ts` | T9 | [x] |
| [T11](T11-notes-and-check.md) | Maintainers' notes, and a look at the result | inline | `docs-site/.vitepress/README.md`, `CONTRIBUTING.md`, `README.md` | T10 | [x] |
