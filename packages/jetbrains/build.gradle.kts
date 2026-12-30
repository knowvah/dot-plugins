import java.util.Properties
import java.util.zip.ZipFile
import java.util.zip.ZipInputStream
import javax.xml.parsers.DocumentBuilderFactory
import org.jetbrains.intellij.platform.gradle.TestFrameworkType
import org.jetbrains.intellij.platform.gradle.tasks.PublishPluginTask
import org.jetbrains.intellij.platform.gradle.tasks.SignPluginTask
import org.jetbrains.intellij.platform.gradle.tasks.VerifyPluginSignatureTask
import org.jetbrains.intellij.platform.gradle.tasks.VerifyPluginTask.FailureLevel
import org.jetbrains.kotlin.gradle.dsl.KotlinVersion

plugins {
    // 2.4 or newer, not 2.1.x: the IDE we compile against ships classes carrying
    // Kotlin 2.4.0 metadata, and an older compiler refuses to read them
    // ("incompatible version of Kotlin ... expected version is 2.1.0").
    // Keep this at or above the Kotlin used by the targeted platform.
    kotlin("jvm") version "2.5.0"
    id("org.jetbrains.intellij.platform") version "2.20.1"
    id("org.jetbrains.kotlinx.kover") version "0.9.11"
}

group = providers.gradleProperty("pluginGroup").get()
version = providers.gradleProperty("pluginVersion").get()

repositories {
    mavenCentral()
    intellijPlatform { defaultRepositories() }
}

/**
 * An installed IDE of a newer line than the oldest supported one. The smoke run opens it, and the plugin verifier
 * checks against it, instead of downloading the newest release.
 *
 * The plugin is never compiled against it. It is always compiled against `platformType`/`platformVersion`, the
 * oldest supported IDE, which Gradle downloads once (about 1.4 GB): a zip compiled against a newer IDE can name
 * what the older one does not have. Compiled against 2026.3, this plugin called `FileEditorManager.Companion` and a
 * Markdown `Resource` constructor that 2026.2 lacks, and the plugin verifier refused it for 2026.2.
 *
 * Set it in `local.properties` (gitignored), as `-PplatformLocalPath=…`, or via the `IDEA_HOME` environment
 * variable. Unset, or set to nothing (`-PplatformLocalPath=`), everything runs in the oldest supported IDE.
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

// The smoke project runs in the same IDE.
extra.set("platformLocalPath", platformLocalPath)

dependencies {
    intellijPlatform {
        // The oldest supported IDE, always: see platformLocalPath above.
        create(
            providers.gradleProperty("platformType"),
            providers.gradleProperty("platformVersion"),
        )

        // JCEF draws the preview and the explorer. As of the 2026.x layout it
        // is no longer part of the platform jars: it ships as the bundled "Web
        // Browser (JCEF)" plugin. Without these, every com.intellij.ui.jcef and
        // org.cef reference fails to resolve.
        //   intellij.platform.ui.jcef → JBCefApp, JBCefBrowser
        //   intellij.libraries.jcef   → org.cef.*, the JCEF library itself
        bundledModule("intellij.platform.ui.jcef")
        bundledModule("intellij.libraries.jcef")

        // `dot` code blocks in the IDE's Markdown preview are drawn by a script this plugin loads into it. The
        // Markdown plugin is bundled with the IDE, and optional for this one: see dot-markdown.xml.
        bundledPlugin("org.intellij.plugins.markdown")

        // For the tests that need an IDE around them (services, settings, editors). Plain rules are tested
        // with JUnit alone.
        testFramework(TestFrameworkType.Platform)

        // The JetBrains Plugin Verifier, for `verifyPlugin`: see pluginVerification below.
        pluginVerifier()

        // The Marketplace's zip signer, for `signPlugin` and `verifyPluginSignature`.
        zipSigner()
    }
    implementation(kotlin("stdlib"))

    testImplementation("junit:junit:4.13.2")
}

tasks.named<Test>("test") {
    // No test starts the IDE's embedded browser: a tab then holds the one-line notice in place of a page. With a
    // desktop the IDE would start a real browser process for every tab a test opens, and one such run hung.
    systemProperty("ide.browser.jcef.enabled", "false")
    // The cases that the TypeScript tests of `packages/language` read too. A change to one runs these tests again.
    val sharedFixtures = layout.projectDirectory.dir("../language/fixtures")
    inputs.dir(sharedFixtures).withPropertyName("sharedFixtures").withPathSensitivity(PathSensitivity.RELATIVE)
    systemProperty("dot.language.fixtures", sharedFixtures.asFile.path)
    useJUnit()
}

// The attribute table and the messages of `packages/language` go into the jar as they are: one copy, read by both
// editors. `dot-table.json` is generated there and is never edited here.
val sharedDataFolder = "dot-language"
val sharedDataFiles = listOf("dot-table.json", "messages.json")
tasks.named<ProcessResources>("processResources") {
    from("../language/data") {
        include(sharedDataFiles)
        into(sharedDataFolder)
    }
}

// --- the listing: what a Marketplace visitor reads --------------------------------

/** The lines of [text] between the line [start] and the line [end], without the two. */
fun linesBetween(text: String, start: (String) -> Boolean, end: (String) -> Boolean): List<String> {
    val lines = text.lines()
    val from = lines.indexOfFirst(start)
    if (from < 0) return emptyList()
    return lines.drop(from + 1).takeWhile { !end(it) }
}

/** `code`, **bold** and [links](https://example.com) in one line of Markdown, as HTML. */
fun inlineHtml(text: String): String = text
    .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    .replace(Regex("`([^`]+)`"), "<code>\$1</code>")
    .replace(Regex("\\*\\*([^*]+)\\*\\*"), "<b>\$1</b>")
    .replace(Regex("\\[([^\\]]+)]\\(([^)\\s]+)\\)"), "<a href=\"\$2\">\$1</a>")

/**
 * The little Markdown the description and the change log are written in, as HTML: paragraphs, and lists of `- `
 * items whose text may run on over the next lines. Nothing else: no Markdown library is among the approved
 * dependencies, and the two texts are ours.
 */
fun markdownToHtml(lines: List<String>): String {
    val blocks = mutableListOf<Pair<Boolean, StringBuilder>>()
    var open = false
    for (line in lines.map(String::trim)) {
        when {
            line.isEmpty() -> open = false
            line.startsWith("- ") -> blocks += true to StringBuilder(line.drop(2))
            open -> blocks.last().second.append(' ').append(line)
            else -> blocks += false to StringBuilder(line)
        }
        if (line.isNotEmpty()) open = true
    }
    val html = StringBuilder()
    var inList = false
    for ((item, text) in blocks) {
        if (item != inList) html.append(if (item) "<ul>" else "</ul>")
        inList = item
        html.append(if (item) "<li>${inlineHtml(text.toString())}</li>" else "<p>${inlineHtml(text.toString())}</p>")
    }
    return html.append(if (inList) "</ul>" else "").toString()
}

// Read through `providers`, so that Gradle sees a changed README or change log and configures again.
fun listingFile(name: String): String = providers.fileContents(layout.projectDirectory.file(name)).asText.orNull
    ?: throw GradleException("$name is missing: the plugin's description and change notes are read from the README and the change log.")
val readme: String = listingFile("README.md")
val changelog: String = listingFile("CHANGELOG.md")
val pluginVersion: String = providers.gradleProperty("pluginVersion").get()

/** The README's text between the two marker comments. */
val listingDescription: String =
    markdownToHtml(linesBetween(readme, { it.trim() == "<!-- Plugin description -->" }, { it.trim() == "<!-- Plugin description end -->" }))

/** The change log's entry for this version: from its `## <version>` heading to the next one. */
val listingChangeNotes: String =
    markdownToHtml(linesBetween(changelog, { it.trim() == "## $pluginVersion" }, { it.startsWith("## ") }))

kotlin {
    jvmToolchain(21)
    compilerOptions {
        // The plugin runs on the IDE's own Kotlin library, and bundles none. IntelliJ IDEA 2026.2, the oldest
        // supported, has 2.4.0. A compiler left at its own 2.5 writes calls to functions that library lacks
        // (the plugin verifier reported kotlin.internal.ThrowNoWhenBranchMatchedExceptionKt).
        apiVersion = KotlinVersion.KOTLIN_2_4
    }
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
        // Both replace what plugin.xml holds, so the README and the change log are the only places to edit.
        description = listingDescription
        changeNotes = listingChangeNotes
        ideaVersion {
            sinceBuild = providers.gradleProperty("pluginSinceBuild")
            // No untilBuild: the plugin uses no API narrow enough to justify
            // locking users out of the next release by default.
            untilBuild = provider { null }
        }
    }

    // Signing and publishing take their four values from environment variables and from nowhere else: no file, no
    // Gradle property, nothing in git. The publish workflow sets them from GitHub secrets of the same names
    // (.github/workflows/publish-jetbrains.yml; CONTRIBUTING.md says how the key is made). With none of them set,
    // `signPlugin` is skipped and `buildPlugin` makes the unsigned zip as ever.
    signing {
        certificateChain = providers.environmentVariable("JETBRAINS_CERTIFICATE_CHAIN")
        privateKey = providers.environmentVariable("JETBRAINS_PRIVATE_KEY")
        password = providers.environmentVariable("JETBRAINS_PRIVATE_KEY_PASSWORD")
    }
    publishing {
        token = providers.environmentVariable("JETBRAINS_PUBLISH_TOKEN")
    }

    // `verifyPlugin` checks the built zip against the two ends of what is supported: the first build of the
    // oldest line (pluginSinceBuild, D8) and the newest release. Each is an IDE of over a gigabyte, downloaded
    // once into Gradle's own cache.
    pluginVerification {
        ides {
            create(providers.gradleProperty("platformType"), providers.gradleProperty("platformVersion"))
            // An installed IDE stands for the newest line.
            if (platformLocalPath != null) {
                local(platformLocalPath)
            } else {
                create(providers.gradleProperty("platformType"), providers.gradleProperty("verifierNewestVersion"))
            }
        }
        // What fails the build: an API that is missing or has changed, an internal API, an API used in a way its
        // owner forbids, a missing dependency, a zip the IDE would refuse. Deprecated and experimental APIs are
        // reported and allowed, because one of each is in use and has no other way:
        // - experimental: the Markdown preview's message pipe, `MarkdownHtmlPanel.getBrowserPipe()`.
        // - deprecated in 2026.3 only: `FileEditorManager.openFile(VirtualFile, boolean)`. What replaces it there,
        //   `requestOpenFile(VirtualFile, FileEditorOpenRequest)`, is not in 2026.2, and the form without a request
        //   answers with another type in each of the two. When 2026.2 is no longer supported, replace the call and
        //   add DEPRECATED_API_USAGES and SCHEDULED_FOR_REMOVAL_API_USAGES below.
        // The report should show no other use of either kind.
        failureLevel = listOf(
            FailureLevel.COMPATIBILITY_PROBLEMS,
            FailureLevel.INTERNAL_API_USAGES,
            FailureLevel.OVERRIDE_ONLY_API_USAGES,
            FailureLevel.NON_EXTENDABLE_API_USAGES,
            FailureLevel.MISSING_DEPENDENCIES,
            FailureLevel.INVALID_PLUGIN,
        )
    }
}

// Only the signed zip is ever uploaded. Left alone, `publishPlugin` takes the unsigned one whenever `signPlugin` did
// no work in the same run, which is also the case when it was skipped for want of a key.
val signedZip = tasks.named<SignPluginTask>("signPlugin").flatMap { it.signedArchiveFile }
tasks.named<PublishPluginTask>("publishPlugin") {
    archiveFiles.setFrom(signedZip)
}

// The signature check reads the zip `signPlugin` wrote. Said this way Gradle knows the order of the two; left at
// its default, a path, it refuses to run them together.
tasks.named<VerifyPluginSignatureTask>("verifyPluginSignature") {
    inputArchiveFile = signedZip
}

// Kotlin line coverage, held at 90% by `koverVerify`, which `check` runs.
//
// Left out, by name, are the two classes that cannot exist without a running embedded browser, which no test
// starts (see the test task above). Neither decides anything: what they do is in functions that are tested.
// A class with logic does not go on this list: its logic moves out, and gets tests.
kover {
    reports {
        filters {
            excludes {
                classes(
                    // One embedded browser and the CEF handlers nested in it. The handlers pass each request to
                    // PageServer (targetOf, mayNavigate, answerUrl, statusOf, mimeTypeOf, Pieces), all tested.
                    "com.knowvah.dot.web.DotBrowser",
                    "com.knowvah.dot.web.DotBrowser\$*",
                    // The JCEF query that carries a page's messages. What it does with a message is Incoming,
                    // and what it sends is receiveCall: both tested, and both in the same file, so the names
                    // here are exact.
                    "com.knowvah.dot.web.HostLink",
                    "com.knowvah.dot.web.HostLink\$*",
                )
            }
        }
        verify {
            rule {
                minBound(90)
            }
        }
    }
}

// --- what the JavaScript side generates (D7) ---------------------------------

/**
 * Runs the pnpm build of this folder (`esbuild.config.mjs`). It writes, under build/generated:
 *   web/        the page scripts and the third-party notices: resources in the jar
 * Nothing it writes is committed, so every build that packages the plugin runs it.
 */
val webBundle = tasks.register<Exec>("webBundle") {
    description = "Builds the page scripts and the notices with pnpm."
    group = "build"

    val pnpm = if (System.getProperty("os.name").startsWith("Windows")) "pnpm.cmd" else "pnpm"
    workingDir = projectDir
    commandLine(pnpm, "run", "build")

    inputs.dir("src/web")
    inputs.dir("scripts")
    inputs.files("esbuild.config.mjs", "package.json")
    // What the build reads from the rest of the workspace: the VS Code extension's notices script, the built
    // packages the pages bundle, and the versions of everything else.
    inputs.files("../../pnpm-lock.yaml")
    inputs.dir("../vscode/build")
    val builtPackages = listOf("core", "explorer", "markdown-it").map { file("../$it/dist") }
    inputs.files(builtPackages.map { fileTree(it) }).withPropertyName("builtPackages")
    outputs.dir(layout.buildDirectory.dir("generated/web"))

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

// --- what ships --------------------------------------------------------------

/**
 * Fails if the zip holds anything of the smoke run: its plugin, or a fixture; and if the plugin's jar lacks the data
 * of the DOT language. The zip is read with the jars inside it. Part of `check`, so no build passes with such a zip.
 */
val checkPluginZip = tasks.register("checkPluginZip") {
    description = "Checks that the plugin's zip holds the language data and nothing of the smoke run."
    group = "verification"

    val zip = tasks.named<Zip>("buildPlugin").flatMap { it.archiveFile }
    inputs.file(zip)
    val fixtures = fileTree("src/test/resources/fixtures").files.map { it.name }
    inputs.property("fixtures", fixtures)
    val dataFiles = sharedDataFiles.map { "$sharedDataFolder/$it" }
    inputs.property("dataFiles", dataFiles)

    doLast {
        val names = mutableListOf<String>()
        ZipFile(zip.get().asFile).use { outer ->
            for (entry in outer.entries()) {
                names += entry.name
                if (!entry.name.endsWith(".jar")) continue
                ZipInputStream(outer.getInputStream(entry)).use { jar ->
                    generateSequence { jar.nextEntry }.forEach { names += "${entry.name}!/${it.name}" }
                }
            }
        }
        val missing = dataFiles.filterNot { file -> names.any { it.endsWith(".jar!/$file") } }
        if (missing.isNotEmpty()) throw GradleException("The plugin's jar lacks the language data: $missing")
        val unwanted = names.filter { name -> "smoke" in name.lowercase() || fixtures.any { name.endsWith("/$it") } }
        if (unwanted.isNotEmpty()) {
            throw GradleException("The plugin's zip holds parts of the smoke run:\n${unwanted.joinToString("\n")}")
        }
        logger.lifecycle("[dot] ${names.size} entries in ${zip.get().asFile.name}, none from the smoke run")
    }
}
tasks.named("check") { dependsOn(checkPluginZip) }

/** The sections the README must have, as `## ` headings. */
val readmeSections = listOf(
    "Features", "Usage", "Choosing a layout engine", "Editing DOT", "Exploring large graphs", "Markdown", "Settings",
    "Limits, and differences from the VS Code extension", "Troubleshooting", "Building from source", "Licensing",
)

/** What the description and the README name since 1.1.0, in lower case. */
val listingFeatures = listOf("completion", "inspections", "go to declaration", "find usages", "rename", "quick documentation", "color")

/** What 1.0.0 said of its highlighting, and neither text may say any more: the colors are the IDE's own now. */
val listingGone = listOf("TextMate", "grammar")

/**
 * Checks what a Marketplace visitor sees, on the built plugin: the description and the change notes in its
 * descriptor, its name, its two icons, and the README's sections. Part of `check`.
 */
val checkListing = tasks.register("checkListing") {
    description = "Checks the description, change notes, name and icons of the built plugin, and the README's sections."
    group = "verification"

    val zip = tasks.named<Zip>("buildPlugin").flatMap { it.archiveFile }
    inputs.file(zip)
    val expectedDescription = listingDescription
    val expectedNotes = listingChangeNotes
    val headings = readme.lines().filter { it.startsWith("## ") }.map { it.drop(3).trim() }
    val sections = readmeSections
    val readmeText = readme.lowercase()
    val features = listingFeatures
    val gone = listingGone
    inputs.property("expected", listOf(expectedDescription, expectedNotes, readmeText) + headings)

    doLast {
        val problems = mutableListOf<String>()
        fun check(ok: Boolean, problem: () -> String) { if (!ok) problems += problem() }
        // The descriptor and the icons are in the plugin's jar, which is in the zip.
        val inJar = mutableMapOf<String, ByteArray>()
        ZipFile(zip.get().asFile).use { outer ->
            for (jar in outer.entries().asSequence().filter { it.name.endsWith(".jar") }) {
                ZipInputStream(outer.getInputStream(jar)).use { stream ->
                    generateSequence { stream.nextEntry }.forEach { inJar[it.name] = stream.readBytes() }
                }
            }
        }
        run {
            fun entry(name: String) = inJar[name]
            val xml = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(entry("META-INF/plugin.xml")!!.inputStream())
            fun text(tag: String) = xml.getElementsByTagName(tag).item(0)?.textContent?.trim().orEmpty()

            check(text("description") == expectedDescription) { "The descriptor's description is not the README's marked section." }
            check(expectedDescription.startsWith("<p>")) { "The description must start with a sentence, not a list." }
            check("Graphviz" in expectedDescription.substringBefore("</p>")) { "The description's first paragraph must name Graphviz." }
            check("https://github.com/knowvah/dot-plugins" in expectedDescription) { "The description must link to the source." }
            check(expectedNotes.startsWith("<ul><li>") && text("change-notes") == expectedNotes) {
                "The descriptor's change notes are not the change log's entry for this version, or the entry is no list."
            }
            val name = text("name")
            check(listOf("plugin", "intellij", "jetbrains").none { it in name.lowercase() } && name.length <= 30) {
                "The Marketplace refuses the name \"$name\"."
            }
            for (icon in listOf("pluginIcon.svg", "pluginIcon_dark.svg")) {
                val bytes = entry("META-INF/$icon")
                val svg = bytes?.toString(Charsets.UTF_8).orEmpty().substringBefore('>')
                check(bytes != null && bytes.size < 3000 && "width=\"40\"" in svg && "height=\"40\"" in svg) {
                    "$icon must be a 40 by 40 SVG under 3 kB."
                }
            }
        }
        (sections - headings.toSet()).forEach { problems += "The README has no section \"$it\"." }
        val described = expectedDescription.lowercase()
        features.filter { it !in described }.forEach { problems += "The description does not name \"$it\"." }
        features.filter { it !in readmeText }.forEach { problems += "The README does not name \"$it\"." }
        gone.filter { it.lowercase() in readmeText }.forEach { problems += "The README still speaks of \"$it\"." }
        if (problems.isNotEmpty()) throw GradleException("The listing:\n${problems.joinToString("\n")}")
        logger.lifecycle("[dot] listing: description ${expectedDescription.length} characters, change notes ${expectedNotes.length}")
    }
}
tasks.named("check") { dependsOn(checkListing) }

// Says which IDEs this build uses, so that it is not a guess.
val compiledAgainst = "${providers.gradleProperty("platformType").get()}-${providers.gradleProperty("platformVersion").get()}"
logger.lifecycle(
    if (platformLocalPath != null) "[dot] compiled against $compiledAgainst; the smoke run and the verifier also use $platformLocalPath"
    else "[dot] compiled against $compiledAgainst; no platformLocalPath set, so everything runs in it",
)
