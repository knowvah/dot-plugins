package com.knowvah.dot.lang

import com.google.gson.JsonElement
import com.google.gson.JsonParser
import java.nio.file.Files
import java.nio.file.Path
import kotlin.io.path.exists
import kotlin.io.path.listDirectoryEntries
import kotlin.io.path.name
import kotlin.io.path.readText

/**
 * One case of the shared fixtures in `packages/language/fixtures`, which the TypeScript tests read too.
 * `fixtures/README.md` there states the format.
 */
class FixtureCase(
    /** The file name without `.gv`. */
    val name: String,
    /** The DOT text, without the caret marker. */
    val text: String,
    /** Where the marker was, or null when the case has none. */
    val caret: Int?,
    /** The parsed `<case>.json`. */
    val expected: JsonElement,
    /** The text of `<case>.after.gv`, or null when the case has none. */
    val after: String?,
) {
    override fun toString(): String = name
}

/** Reads the shared cases, as `packages/language/test/helpers/fixtures.ts` does. */
object SharedFixtures {
    /** How a cursor is written in a `.gv` fixture. */
    const val CARET = "<caret>"
    private const val SOURCE_SUFFIX = ".gv"
    private const val AFTER_SUFFIX = ".after$SOURCE_SUFFIX"

    /** The folder with one folder per kind. The build names it: `dot.language.fixtures` in `build.gradle.kts`. */
    val root: Path = Path.of(checkNotNull(System.getProperty("dot.language.fixtures")) { "dot.language.fixtures is not set" })

    private fun readCase(folder: Path, kind: String, name: String): FixtureCase {
        val label = "$kind/$name$SOURCE_SUFFIX"
        val json = folder.resolve("$name.json")
        check(json.exists()) { "Fixture $label has no $name.json beside it" }
        val source = folder.resolve("$name$SOURCE_SUFFIX").readText()
        val caret = source.indexOf(CARET).takeIf { it >= 0 }
        val text = if (caret == null) source else source.removeRange(caret, caret + CARET.length)
        check(CARET !in text) { "Fixture $label has more than one $CARET" }
        val after = folder.resolve("$name$AFTER_SUFFIX").takeIf(Files::exists)?.readText()
        return FixtureCase(name, text, caret, JsonParser.parseString(json.readText()), after)
    }

    /** Every case of [kind], in the order of the names. */
    fun cases(kind: String, root: Path = this.root): List<FixtureCase> {
        val folder = root.resolve(kind)
        check(folder.exists()) { "No fixture folder for kind \"$kind\" in $root" }
        return folder.listDirectoryEntries("*$SOURCE_SUFFIX")
            .map { it.name }
            .filterNot { it.endsWith(AFTER_SUFFIX) }
            .map { it.removeSuffix(SOURCE_SUFFIX) }
            .sorted()
            .map { readCase(folder, kind, it) }
    }
}
