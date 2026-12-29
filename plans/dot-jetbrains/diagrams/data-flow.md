# Flows

## Preview

```plantuml
@startuml
actor User
participant "DotPreviewEditor" as ed
participant "PageServer" as srv
participant "Preview page" as page
participant "Render worker" as w
User -> ed : types
ed -> ed : wait 200 ms
ed -> page : render(id, engine, colour, timeout)
page -> srv : GET /source?id
srv -> page : text
page -> w : start, post request
alt answer in time
  w -> page : SVG or error
else timeout
  page -> w : terminate
end
page -> ed : rendered(id, ok, timedOut)
ed -> User : explorer offer, if timedOut
@enduml
```

## Explorer, file without positions

```plantuml
@startuml
actor User
participant "ExplorerEditor" as ed
participant "PageServer" as srv
participant "Explorer page" as page
participant "Layout worker" as w
User -> ed : Open in Explorer
page -> ed : ready
ed -> page : open(version, engine, corner)
page -> srv : GET /file?v
srv -> page : bytes
page -> ed : received, result(needs-layout)
page -> srv : GET /file?v
srv -> page : bytes
page -> w : lay out with engine
page -> ed : layout(started)
ed -> User : title "Explore name (engine)"
alt done
  w -> page : file with positions
  page -> ed : layout(done), result(ready)
else process ends (out of memory)
  ed -> page : load again
  ed -> page : open(..., layoutProblem)
end
@enduml
```

## Markdown

```plantuml
@startuml
participant "Markdown preview" as md
participant "DotMarkdownExtension" as ext
participant "Bridge script" as b
md -> ext : scripts, styles, resources?
ext -> md : settings script, markdown.js, css
md -> b : loads
b -> b : find code.language-dot*, render
ext -> b : dot.settings (pipe), when settings change
md -> b : content replaced
b -> b : render new blocks
@enduml
```
