# dot-explorer

Planning documents for `@knowvah/dot-explorer`, an interactive viewer for DOT
graphs that are too large for the SVG preview.

Status, 2026-12-27: every milestone, M0 to M6, is done. That includes layout for files
without positions, the real drawing, and Focus, the topological fisheye.

| Document | What it answers |
|---|---|
| [design.md](design.md) | What we build, the decisions and why, and the risks |
| [roadmap.md](roadmap.md) | The milestones, what each one lets you try, and its pass/fail checks |
| [websites.md](websites.md) | How to use the explorer on a VitePress, Docusaurus, Eleventy or React site |
| [m0-findings.md](m0-findings.md) | Which renderer we chose, the measurements behind it, and what was not tested |
| [testing.md](testing.md) | What is unit tested, how rendering and speed are checked, and how the fisheye is compared with C |

Current focus is VS Code. JetBrains is deferred; see
[Later](roadmap.md#later-jetbrains).
