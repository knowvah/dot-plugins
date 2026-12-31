# Data flow

From a push or a pull request to the site.

```plantuml
@startuml
actor Contributor
participant "Docs workflow: build" as Build
participant "GitHub Packages" as GHP
participant "docs:build" as Site
participant "Docs workflow: deploy" as Deploy
participant "GitHub Pages" as Pages

Contributor -> Build : pull request or push to main
Build -> GHP : pnpm install, read-only token
alt this repository
  GHP --> Build : @knowvah/theme
  Build -> Site : DOCS_REQUIRE_THEME=1
else a fork
  GHP --> Build : refused, theme skipped
  Build -> Site : plain look, one warning
end
Site -> Site : out-of-date list, logo, vitepress build
Site --> Build : dist, or failure on a dead link
opt main only
  Build -> Deploy : dist as an artifact
  Deploy -> Pages : deploy
end
@enduml
```
