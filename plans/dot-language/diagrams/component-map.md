# Components

What is new (`packages/language`, the two `language` layers) and what it reads. The arrows say who reads whom.

```plantuml
@startuml
package "packages/language (new, private)" {
  [lexer, parser, model] as core
  [checks, completion, outline,\nnodes, hover, colours] as analysis
  database "data/\ndot-table.json\nmessages.json" as data
  folder "fixtures/" as fixtures
  [scripts/generate-table] as gen
}
package "packages/vscode" {
  [src/language providers] as vsproviders
  [extension.ts] as ext
  [preview, explorer (unchanged)] as vsold
}
package "packages/jetbrains (Kotlin)" {
  [lang: language, lexer, parser, PSI,\nhighlighter] as jblang
  [lang/model: table, model] as jbmodel
  [inspections, completion,\ndocumentation, structure,\nnavigation] as jbfeatures
  [preview, explorer, engine warning\n(unchanged behaviour)] as jbold
}
package "Outside, read only" {
  [dot-engine catalogue\n(pinned commit)] as catalogue
  [Graphviz colour files\n(pinned tag)] as gvcolors
  [@knowvah/dot-engine parse] as engine
  [dot-engine.knowvah.com] as site
}

gen --> catalogue : reads when regenerating
gen --> gvcolors : reads when regenerating
gen --> data : writes
analysis --> core : uses
analysis --> data : reads
core ..> engine : tests compare errors
vsproviders --> analysis : calls
ext --> vsproviders : registers
jblang ..> fixtures : tests read
jbmodel --> data : reads from the jar
jbfeatures --> jbmodel : uses
jbfeatures --> jblang : uses
jbfeatures ..> fixtures : tests read
analysis ..> fixtures : tests read
jbold --> jblang : engine warning uses the DOT language
vsproviders ..> site : hover links
jbfeatures ..> site : hover links
@enduml
```
