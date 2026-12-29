# Components

```plantuml
@startuml
package "packages/jetbrains (Kotlin)" {
  [engine] as engine
  [settings] as settings
  [lang (TextMate bundle)] as lang
  [preview (split editor)] as preview
  [diagnostics, actions] as actions
  [explorer (tab, service)] as explorer
  [markdown hook] as md
  [web (PageServer, DotBrowser)] as web
}
package "packages/jetbrains/src/web (TypeScript)" {
  [preview page + render worker] as ppage
  [explorer page + layout worker] as epage
  [markdown bridge] as bridge
}
package "Existing, read only" {
  [@knowvah/dot-core] as core
  [@knowvah/dot-explorer] as viewer
  [@knowvah/dot-engine] as dotengine
  [packages/vscode grammar, notices] as vscode
}
[IDE Markdown preview] as mdpreview

preview --> web : creates a browser
explorer --> web : creates a browser
web --> ppage : serves, sends render
web --> epage : serves, sends open
preview --> engine : chosen engine
explorer --> engine : chosen engine
actions --> engine : pick, clear
engine --> settings : default engine
md --> mdpreview : adds script and styles
mdpreview --> bridge : loads
ppage --> core : renders SVG
bridge --> core : renders SVG
epage --> viewer : draws
epage --> dotengine : lays out
core --> dotengine : uses
lang --> vscode : bundle copied at build
@enduml
```
