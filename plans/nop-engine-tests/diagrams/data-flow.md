# Data flow

How `engine=nop2` in a fence reaches the engine. A test per arrow that carries the name.

```plantuml
@startuml
participant Fence
participant Plugin
participant "Component" as C
participant "dot-engine" as E

Fence -> Plugin : info string "dot engine=nop2 [client]"
alt build mode
  Plugin -> E : graph, "nop2"
  E --> Plugin : SVG with the file's own edge route
else client mode
  Plugin -> C : attributes graph, engine="nop2"
  C -> E : graph, "nop2"
  E --> C : SVG with the file's own edge route
end
@enduml
```
