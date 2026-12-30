# Flows

## A check, from keystroke to squiggle, in each editor

```plantuml
@startuml
actor User
participant "VS Code" as vs
participant "src/language/validation" as val
participant "@knowvah/dot-language" as lang
participant "IntelliJ" as ij
participant "DotParser + inspections" as kt
database "dot-table.json\nmessages.json" as data

== VS Code ==
User -> vs : types
vs -> val : document changed
val -> val : wait 200 ms; skip if over the size limit
val -> lang : buildModel(text), diagnose(model, options)
lang -> data : attribute, values, message text
lang --> val : diagnostics with ranges and fixes
val -> vs : set collection "dot-language"
vs --> User : squiggles, quick fixes

== JetBrains ==
User -> ij : types
ij -> kt : highlighting pass
kt -> data : attribute, values, message text
kt --> ij : error elements, problems with quick fixes
ij --> User : squiggles, quick fixes
@enduml
```

## How one fixture holds both editors

```plantuml
@startuml
participant "TypeScript task" as ts
database "fixtures/<kind>/<case>.gv + .json" as fx
participant "vitest" as vt
participant "Kotlin task" as kotlin
participant "Gradle test" as gt

ts -> fx : writes the case and the expected answer
vt -> fx : reads
vt -> vt : TypeScript answer equals expected
kotlin -> fx : reads, never changes
gt -> fx : reads through the fixtures path set in build.gradle.kts
gt -> gt : Kotlin answer equals expected
@enduml
```

## Regenerating the table (by hand, when dot-engine's docs change)

```plantuml
@startuml
actor Maintainer
participant "generate-table.mjs" as gen
participant "raw.githubusercontent.com\nknowvah/dot-engine @ commit" as gh
participant "gitlab.com graphviz @ tag" as gl
database "data/dot-table.json" as table

Maintainer -> gen : run with a commit and a tag
gen -> gh : catalogue JSON files
gen -> gl : color_names, svgcolor_names
gen -> gen : check fields; fail loudly if one is missing
gen -> table : write, sorted
Maintainer -> Maintainer : run the tests, commit
@enduml
```
