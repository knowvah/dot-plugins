import java.util.Properties

plugins {
    kotlin("jvm") version "2.5.0"
    id("org.jetbrains.intellij.platform") version "2.20.1"
}
group = "spike"
version = "0.0.1"
repositories {
    mavenCentral()
    intellijPlatform { defaultRepositories() }
}
val local = Properties().apply { file("local.properties").inputStream().use { load(it) } }
dependencies {
    intellijPlatform {
        local(local.getProperty("platformLocalPath"))
        bundledModule("intellij.platform.ui.jcef")
        bundledModule("intellij.libraries.jcef")
    }
    implementation(kotlin("stdlib"))
}
kotlin { jvmToolchain(21) }
intellijPlatform {
    buildSearchableOptions = false
    instrumentCode = false
    pluginConfiguration { ideaVersion { sinceBuild = "262"; untilBuild = provider { null } } }
}
tasks.named<JavaExec>("runIde") {
    systemProperty("spike.out", layout.projectDirectory.dir("out").asFile.absolutePath)
    systemProperty("spike.graphs", providers.gradleProperty("spikeGraphs").get())
    systemProperty("spike.modes", providers.gradleProperty("spikeModes").getOrElse("windowed,osr"))
    systemProperty("jb.consents.confirmation.enabled", "false")
    systemProperty("jb.privacy.policy.text", "<!--999.999-->")
    systemProperty("idea.trust.all.projects", "true")
    systemProperty("ide.show.tips.on.startup.default.value", "false")
}
