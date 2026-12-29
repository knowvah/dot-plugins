import groovy.json.JsonSlurper
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

// The smoke run: a second plugin, never shipped, that is installed beside the real one in a sandbox IDE. It opens the
// fixtures in the preview and the explorer, writes what they reported to build/smoke/result.json of the main project,
// and closes the IDE. `./gradlew smokeTest` starts that IDE, prints one line per check, and fails if a check failed
// or the IDE did not finish in time.
//
// It opens a real IDE window, and the pages need WebGL2: it is not part of `check`.

plugins {
    kotlin("jvm")
    id("org.jetbrains.intellij.platform")
}

group = "com.knowvah.dot"
version = "0.0.0"

repositories {
    mavenCentral()
    intellijPlatform { defaultRepositories() }
}

val platformLocalPath = rootProject.extra.get("platformLocalPath") as String?

dependencies {
    intellijPlatform {
        // Compiled against the oldest supported IDE, as the plugin is (see the main build file).
        create(providers.gradleProperty("platformType"), providers.gradleProperty("platformVersion"))
        // The run looks into the pages: the explorer's browser, and the Markdown preview's message pipe.
        bundledModule("intellij.platform.ui.jcef")
        bundledModule("intellij.libraries.jcef")
        bundledPlugin("org.intellij.plugins.markdown")
        // The plugin under test: on the compile classpath here, and installed in this project's sandboxes.
        localPlugin(project(":"))
    }
    implementation(kotlin("stdlib"))

    testImplementation("junit:junit:4.13.2")
}

kotlin {
    jvmToolchain(21)
}

tasks.named<Test>("test") {
    useJUnit()
}

intellijPlatform {
    buildSearchableOptions = false
    instrumentCode = false

    pluginConfiguration {
        ideaVersion {
            sinceBuild = providers.gradleProperty("pluginSinceBuild")
            untilBuild = provider { null }
        }
    }
}

// This plugin is for the sandbox only. A task named on the command line runs in every project that has it, so
// `./gradlew publishPlugin` or `./gradlew runIde` would reach this project too: these are off here for good. With
// `buildPlugin` off there is no zip of it either.
listOf("publishPlugin", "signPlugin", "verifyPlugin", "verifyPluginSignature", "buildPlugin", "runIde").forEach { name ->
    tasks.named(name) { enabled = false }
}

val smokeFolder = rootProject.layout.buildDirectory.dir("smoke")

// The project the IDE opens: a fresh copy of the fixtures every time, without what the IDE wrote the time before.
val smokeProject = tasks.register<Sync>("smokeProject") {
    from(rootProject.layout.projectDirectory.dir("src/test/resources/fixtures"))
    from(layout.projectDirectory.dir("fixtures"))
    into(smokeFolder.map { it.dir("project") })
}

intellijPlatformTesting.runIde.register("smokeTest") {
    // An installed IDE, when one is named: the plugin as it ships, compiled against the oldest supported IDE, then
    // runs in a newer one. Without one the run is in the oldest, as in CI.
    if (platformLocalPath != null) {
        localPath = file(platformLocalPath)
        // Its settings apart from those of the oldest IDE, which a run without an installed IDE uses.
        sandboxDirectory = rootProject.layout.projectDirectory.dir(".intellijPlatform/sandbox/smoke/installed")
    }
    task {
        description = "Starts a sandbox IDE that opens the fixtures in the preview and the explorer, and fails if a check fails."
        group = "verification"
        dependsOn(smokeProject, ":checkPluginZip")
        // After the unit tests when both are asked for: they start processes too, and this one counts its own.
        mustRunAfter(":test", "test")

        val folder = smokeFolder.get().asFile
        val result = File(folder, "result.json")
        val endedAtLimit = File(folder, "ended-at-limit")
        val limitMinutes = 5L

        systemProperty("dot.smoke.out", folder.absolutePath)
        // The folder of the two real graphs of the speed checks. Not set: the run says it skipped them.
        val graphs = providers.environmentVariable("DOT_EXPLORER_GRAPHS_DIR").getOrElse("")
        systemProperty("dot.smoke.graphs", graphs)
        // As runIde in the main project: no first-run dialog may stand in front of the run.
        systemProperty("jb.consents.confirmation.enabled", "false")
        systemProperty("jb.privacy.policy.text", "<!--999.999-->")
        systemProperty("idea.trust.all.projects", "true")
        systemProperty("ide.show.tips.on.startup.default.value", "false")
        // On settings that are new, as in CI, the IDE opens a dialog about its new UI when the project opens, and the
        // run waits behind it until the limit. Seen with 2026.2 on Linux.
        systemProperty("ide.experimental.ui.onboarding", "false")
        // The plugin's debug lines hold what a page wrote to its console. Not with the real graphs: a page's error
        // could quote the file it was given, and nothing of those files may reach a log.
        if (graphs.isEmpty()) systemProperty("idea.log.debug.categories", "#com.knowvah.dot")
        // `-PsoftwareRendering`, for a machine without a GPU and without a desktop session (CI under xvfb, a
        // container). The browser draws WebGL in software, which Chromium does only when told to: the explorer needs
        // WebGL2, and without this it says so and its checks fail. And the browser runs without its process sandbox,
        // which needs user namespaces that a container or a locked-down runner does not give; without them no page
        // ever loads. The only pages loaded here are the plugin's own.
        if (providers.gradleProperty("softwareRendering").isPresent) {
            systemProperty("ide.browser.jcef.gpu.disable", "true")
            systemProperty("ide.browser.jcef.extra.args", "--enable-unsafe-swiftshader")
            systemProperty("ide.browser.jcef.sandbox.enable", "false")
        }
        args(File(folder, "project").absolutePath)
        // The result file says how the run went. An IDE ended at the limit has an exit value of its own.
        isIgnoreExitValue = true

        // The tabs the IDE had open the time before are kept in its settings, not in the project. Without them every
        // run starts with no tab, as the first run on a new machine does.
        val openTabs = sandboxConfigDirectory.map { it.dir("workspace") }

        // The plugin logs every time a page's process ends. A page that is drawn and then lost has still told the
        // run that it was ready, so the log of this run is read for that too, and for any warning of the plugin's.
        val ideLog = sandboxLogDirectory.map { it.file("idea.log") }

        doFirst {
            result.delete()
            endedAtLimit.delete()
            ideLog.get().asFile.delete()
            openTabs.get().asFile.deleteRecursively()
            // The IDE is the process this task is about to start: the one child of this Gradle process that is new.
            // A thread waits for it. If it is still there at the limit, the IDE is ended with every process it
            // started (its browser runs in processes of its own, which would otherwise stay behind).
            val daemon = ProcessHandle.current()
            val before = daemon.children().map { it.pid() }.toList().toSet()
            Thread {
                val deadline = System.nanoTime() + TimeUnit.MINUTES.toNanos(limitMinutes)
                var ide: ProcessHandle? = null
                while (ide == null && System.nanoTime() < deadline) {
                    Thread.sleep(200)
                    ide = daemon.children().filter { it.pid() !in before }.findFirst().orElse(null)
                }
                try {
                    ide?.onExit()?.get(deadline - System.nanoTime(), TimeUnit.NANOSECONDS)
                } catch (_: TimeoutException) {
                    endedAtLimit.writeText("The IDE was ended after $limitMinutes minutes.\n")
                    val started = ide!!.descendants().toList()
                    ide.destroyForcibly()
                    started.forEach { it.destroyForcibly() }
                }
            }.apply { isDaemon = true }.start()
        }

        doLast {
            if (endedAtLimit.exists()) {
                throw GradleException("Smoke run: the IDE did not finish within $limitMinutes minutes and was ended.")
            }
            if (!result.exists()) {
                throw GradleException("Smoke run: the IDE closed without writing ${result.path}.")
            }
            @Suppress("UNCHECKED_CAST")
            val checks = (JsonSlurper().parse(result) as Map<String, Any?>)["checks"] as List<Map<String, Any?>>
            checks.forEach {
                val mark = if (it["skipped"] == true) "SKIP" else if (it["ok"] == true) "PASS" else "FAIL"
                println("$mark  ${it["name"]}: ${it["detail"]}")
            }
            val log = ideLog.get().asFile
            val ours = if (log.exists()) log.readLines().filter { "#com.knowvah.dot" in it } else emptyList()
            val ended = ours.count { "process ended" in it }
            println("${if (ended == 0) "PASS" else "FAIL"}  no page's process ended: $ended ended")
            // Such as the grammar not being found in the plugin's folder: no check above opens anything that
            // would show it, and the plugin says it once, as a warning.
            val warnings = ours.count { " WARN " in it }
            println("${if (warnings == 0) "PASS" else "FAIL"}  the plugin logged no warning: $warnings logged")
            val failed = checks.filter { it["ok"] != true }.map { it["name"] } +
                listOfNotNull("a page's process ended".takeIf { ended > 0 }, "the plugin logged a warning".takeIf { warnings > 0 })
            if (failed.isNotEmpty()) throw GradleException("Smoke run: failed: ${failed.joinToString()}")
            if (checks.none { it["skipped"] != true }) throw GradleException("Smoke run: no check ran.")
        }
    }
}
