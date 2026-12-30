# What the mission touches

```plantuml
@startuml
package "docs-site" {
  [getting-started.md] as gs
  [choose-a-plugin.md] as cp
  [index.md] as home
  [i18n.ts, locale.ts] as nav
  [page-facts.test.ts] as facts
  [custom.css] as css
}
package "read only" {
  [package.json of each package] as pkg
  [.release-please-manifest.json] as manifest
  [vitepress plugin] as plugin
}
home --> gs
home --> cp
cp --> gs : shared sections
nav --> gs
nav --> cp
facts ..> gs : compares
facts ..> cp : compares
facts ..> css
facts ..> pkg
facts ..> manifest
facts ..> plugin : makes the error panel
@enduml
```
