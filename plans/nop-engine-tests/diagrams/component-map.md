# Component map

What draws the graph in each plugin, and which task tests it. Nothing in the picture changes.

```plantuml
@startuml
package "Markdown plugins (T1)" {
  [markdown-it]
  [vitepress]
  [eleventy]
  [docusaurus]
}
package "Drawn in the browser (T2)" {
  [dot-diagram element]
  [Vue DotDiagram]
  [React DotDiagram]
}
package "Editor previews (T3)" {
  [vscode]
  [jetbrains web]
}
[core: renderDotSvg] as Build
[core: renderDiagram] as Client
[dot-engine nop2] as Engine

[vitepress] --> [markdown-it]
[eleventy] --> [markdown-it]
[vscode] --> [markdown-it] : Markdown preview
[markdown-it] ..> [dot-diagram element] : client mode
[eleventy] ..> [dot-diagram element] : client mode
[vitepress] ..> [Vue DotDiagram] : client mode
[docusaurus] ..> [React DotDiagram] : client mode
[markdown-it] --> Build : build mode
[docusaurus] --> Build : build mode
[vscode] --> Build
[jetbrains web] --> Build
[dot-diagram element] --> Client
[Vue DotDiagram] --> Client
[React DotDiagram] --> Client
Build --> Engine
Client --> Engine
@enduml
```
