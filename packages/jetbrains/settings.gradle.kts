// The JetBrains plugin is a standalone Gradle build. It is not part of the pnpm
// workspace's `pnpm -r` fan-out for its Kotlin side: Gradle runs the web build
// (the `webBundle` task) and packages what it generates. Nothing generated is
// committed.
//
// No toolchain resolver plugin: JDK 21 has to be installed (CI installs it).
rootProject.name = "dot-jetbrains"

// The smoke run's own plugin, installed beside this one in a sandbox IDE by `./gradlew smokeTest`. Never shipped.
include("smoke")
