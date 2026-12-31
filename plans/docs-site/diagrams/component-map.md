# Component map

Proposed state.

```plantuml
@startuml
left to right direction
package "docs-site (private)" {
  [config.ts] as config
  [i18n.ts] as i18n
  [locales/*.ts] as locales
  [theme-source.ts] as source
  [sample-fence.ts] as fence
  [theme/index.ts] as theme
  [DotSample.vue] as sample
  [StaleBanner.vue] as banner
  folder "pages/" as pages
}
package "packages/" {
  [vitepress-plugin-dot] as plugin
}
cloud "GitHub Packages" {
  [@knowvah/theme] as kv
}
cloud "npm" {
  [@knowvah/dot-engine] as engine
}
config --> plugin : withDot, build time
config --> i18n : navigation, languages
i18n --> locales : reads the folder
config --> source : is the theme installed?
source --> kv : CSS and logo, optional
config --> fence : ```dot sample
fence --> sample : emits <DotSample>
sample --> engine : draws in the browser
plugin --> engine : draws at build time
theme --> banner : above each page
pages --> config : rendered by
@enduml
```
