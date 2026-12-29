import java.util.Properties
import org.jetbrains.intellij.platform.gradle.TestFrameworkType
import org.jetbrains.intellij.platform.gradle.tasks.PrepareSandboxTask

plugins {
    // 2.4 or newer, not 2.1.x: the IDE we compile against ships classes carrying
    // Kotlin 2.4.0 metadata, and an older compiler refuses to read them
    // ("incompatible version of Kotlin ... expected version is 2.1.0").
    // Keep this at or above the Kotlin used by the targeted platform.
    kotlin("jvm") version "2.5.0"
    id("org.jetbrains.intellij.platform") version "2.20.1"
}

group = providers.gradleProperty("pluginGroup").get()
version = providers.gradleProperty("pluginVersion").get()

repositories {
    mavenCentral()
    intellijPlatform { defaultRepositories() }
}

/**
 * An installed IDE to build against, instead of downloading one.
 *
 * The platform artifact is about 1.2 GB, and a single read timeout during that
 * transfer discards the whole thing. Any locally installed JetBrains IDE of a
 * recent enough build serves the same purpose, so this is checked first.
 *
 * Set it in `local.properties` (gitignored), as `-PplatformLocalPath=…`, or via
 * the `IDEA_HOME` environment variable. Unset, the build falls back to
 * downloading `platformType`/`platformVersion`.
 */
// local.properties is read here rather than injected as a Gradle property from
// settings.gradle.kts: by the time a settings script runs, Gradle has already
// fixed the project-property map, so a late System.setProperty is silently
// ignored and the build quietly falls back to downloading.
fun localProperty(name: String): String? {
    val propertiesFile = file("local.properties")
    if (!propertiesFile.exists()) return null
    val properties = Properties()
    propertiesFile.inputStream().use { stream -> properties.load(stream) }
    return properties.getProperty(name)
}

val platformLocalPath: String? =
    (providers.gradleProperty("platformLocalPath").orNull
        ?: localProperty("platformLocalPath")
        ?: System.getenv("IDEA_HOME"))
        ?.trim()
        ?.takeIf { it.isNotEmpty() }

dependencies {
    intellijPlatform {
        if (platformLocalPath != null) {
            local(platformLocalPath)
        } else {
            create(
                providers.gradleProperty("platformType"),
                providers.gradleProperty("platformVersion"),
            )
        }

        // JCEF draws the preview and the explorer. As of the 2026.x layout it
        // is no longer part of the platform jars: it ships as the bundled "Web
        // Browser (JCEF)" plugin. Without these, every com.intellij.ui.jcef and
        // org.cef reference fails to resolve.
        //   intellij.platform.ui.jcef → JBCefApp, JBCefBrowser
        //   intellij.libraries.jcef   → org.cef.*, the JCEF library itself
        bundledModule("intellij.platform.ui.jcef")
        bundledModule("intellij.libraries.jcef")

        // Highlighting comes from the IDE's TextMate support, given the VS Code extension's grammar. The plugin
        // is bundled with the IDE, and optional for this one: see dot-textmate.xml.
        bundledPlugin("org.jetbrains.plugins.textmate")

        // `dot` code blocks in the IDE's Markdown preview are drawn by a script this plugin loads into it. The
        // Markdown plugin is bundled with the IDE, and optional for this one: see dot-markdown.xml.
        bundledPlugin("org.intellij.plugins.markdown")

        // For the tests that need an IDE around them (services, settings, editors). Plain rules are tested
        // with JUnit alone.
        testFramework(TestFrameworkType.Platform)
    }
    implementation(kotlin("stdlib"))

    testImplementation("junit:junit:4.13.2")
}

tasks.named<Test>("test") {
    // No test starts the IDE's embedded browser: a tab then holds the one-line notice in place of a page. With a
    // desktop the IDE would start a real browser process for every tab a test opens, and one such run hung.
    systemProperty("ide.browser.jcef.enabled", "false")
    useJUnit()
}

kotlin {
    jvmToolchain(21)
}

intellijPlatform {
    // buildSearchableOptions launches a full headless IDE to pre-index this
    // plugin's settings for the Settings search box. It is the only task in
    // the build that needs the IDE *runtime* rather than its jars, it adds
    // minutes to every build, and the plugin's few settings are trivially
    // findable under "DOT". Off.
    buildSearchableOptions = false

    // instrumentCode compiles GUI .form files and weaves @NotNull assertions.
    // This plugin has no .form files, and against a local IDE install the task
    // resolves a bogus "<JDK_HOME>/Packages" path and fails outright. Nothing
    // is lost by skipping work there is none of.
    instrumentCode = false

    pluginConfiguration {
        ideaVersion {
            sinceBuild = providers.gradleProperty("pluginSinceBuild")
            // No untilBuild: the plugin uses no API narrow enough to justify
            // locking users out of the next release by default.
            untilBuild = provider { null }
        }
    }
}

// --- what the JavaScript side generates (D7) ---------------------------------

/**
 * Runs the pnpm build of this folder (`esbuild.config.mjs`). It writes, under build/generated:
 *   web/        the page scripts and the third-party notices: resources in the jar
 *   textmate/   the TextMate bundle: a folder beside the jar, because the IDE takes a real path
 * Nothing it writes is committed, so every build that packages the plugin runs it.
 */
val webBundle = tasks.register<Exec>("webBundle") {
    description = "Builds the page scripts, the notices and the TextMate bundle with pnpm."
    group = "build"

    val pnpm = if (System.getProperty("os.name").startsWith("Windows")) "pnpm.cmd" else "pnpm"
    workingDir = projectDir
    commandLine(pnpm, "run", "build")

    inputs.dir("src/web")
    inputs.dir("scripts")
    inputs.files("esbuild.config.mjs", "package.json")
    // What the build reads from the rest of the workspace: the VS Code extension's language files and notices
    // script, the built packages the pages bundle, and the versions of everything else.
    inputs.files("../vscode/package.json", "../vscode/language-configuration.json", "../../pnpm-lock.yaml")
    inputs.dir("../vscode/syntaxes")
    inputs.dir("../vscode/build")
    val builtPackages = listOf("core", "explorer", "markdown-it").map { file("../$it/dist") }
    inputs.files(builtPackages.map { fileTree(it) }).withPropertyName("builtPackages")
    outputs.dir(layout.buildDirectory.dir("generated/web"))
    outputs.dir(layout.buildDirectory.dir("generated/textmate"))

    val searchPath = providers.environmentVariable("PATH").orElse("")
    doFirst {
        val missing = builtPackages.filterNot { it.isDirectory }
        if (missing.isNotEmpty()) {
            throw GradleException(
                "The workspace is not built: ${missing.joinToString { it.path }} missing.\n" +
                    "At the repository root, run:  pnpm install && pnpm -r build",
            )
        }
        val found = searchPath.get().split(File.pathSeparator).any { File(it, pnpm).canExecute() }
        if (!found) {
            throw GradleException(
                "pnpm is not on the PATH, and the plugin's pages are built with it.\n" +
                    "Install it (https://pnpm.io/installation), then at the repository root run:  " +
                    "pnpm install && pnpm -r build",
            )
        }
    }
}

sourceSets {
    main {
        resources.srcDir(files(layout.buildDirectory.dir("generated/web")).builtBy(webBundle))
    }
}

// The TextMate bundle goes to <plugin folder>/bundles/dot in every sandbox, and so in the zip.
tasks.withType<PrepareSandboxTask>().configureEach {
    from(files(layout.buildDirectory.dir("generated/textmate")).builtBy(webBundle)) {
        into(pluginName.map { "$it/bundles" })
    }
}

// The sandbox IDE starts on a fresh configuration every time it is wiped. These keep its first-run dialogs
// (consent, trust, tips) from standing in front of what is being checked.
tasks.named<JavaExec>("runIde") {
    systemProperty("jb.consents.confirmation.enabled", "false")
    systemProperty("jb.privacy.policy.text", "<!--999.999-->")
    systemProperty("idea.trust.all.projects", "true")
    systemProperty("ide.show.tips.on.startup.default.value", "false")
    // The plugin's debug lines (what a page reported, a page's console) in the sandbox's log.
    systemProperty("idea.log.debug.categories", "#com.knowvah.dot")
}

// Surfaces which platform the build resolved, so "it is downloading again" is a
// visible fact rather than something inferred from network activity.
logger.lifecycle(
    if (platformLocalPath != null) "[dot] building against local IDE: $platformLocalPath"
    else "[dot] no platformLocalPath set: downloading " +
        "${providers.gradleProperty("platformType").get()}-" +
        "${providers.gradleProperty("platformVersion").get()}",
)
