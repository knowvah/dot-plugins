# How a reader moves

```plantuml
@startuml
actor Reader
participant "Start page" as home
participant "Choose a plugin" as cp
participant "Getting started" as gs
participant "Plugin page, or README until it exists" as plugin
Reader -> home
home -> gs : "Get started"
home -> cp : "Choose a plugin"
cp -> plugin : install and set up
plugin -> gs : version, fence, dark mode, errors, large graphs
gs -> cp : another tool than VitePress
@enduml
```
