# Batch 1: the two pages

One after another, inline. Nothing runs in parallel, because T1 and T2 change the same files.

| ID | Description | Agent | Writes | Depends on | Done |
|---|---|---|---|---|---|
| [T1](T1-getting-started.md) | Getting started | inline | page, navigation, tests | none | [x] |
| [T2](T2-choose-a-plugin.md) | Choose a plugin, start page | inline | page, navigation, tests | T1 | [x] |
| [T3](T3-check.md) | Follow the steps, look at the site, notes | inline | `.vitepress/README.md`, corrections | T1, T2 | [x] |

## For both pages

- Short sentences and common words: many readers do not have English as their first language. Say what the reader does.
- No Graphviz lessons: link to `https://dot-engine.knowvah.com/docs/` for DOT itself.
- Check every sentence against the code, not against a README. The [facts](../decisions.md#facts-checked-while-planning)
  are a start.
- Only `::: tip` and `::: warning` boxes. Nothing wider than a phone, except code and tables that scroll by themselves.
- Links within the site start with `/` and have no `.md`, as the tests expect. Give headings that others link to
  a fixed anchor ([D1](../decisions.md#d1-addresses)).
- On security, one sentence and the link to `https://github.com/knowvah/dot-engine#security`, on "Choose a plugin".
