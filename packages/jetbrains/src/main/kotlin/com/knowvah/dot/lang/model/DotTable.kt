// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang.model

import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParser

private const val RESOURCE = "/dot-language/dot-table.json"

/** Red, green, blue and alpha, each 0 to 255. */
data class Rgba(val red: Int, val green: Int, val blue: Int, val alpha: Int)

/** One attribute of the table. The fields are those of `AttributeInfo` in `packages/language/src/table.ts`. */
data class AttributeInfo(
    val name: String,
    val appliesTo: List<DotPlace>,
    /** The layout engines that read it; null for all of them. */
    val engines: List<String>?,
    /** The catalogue's type name, or `string`, `int`, `double`. */
    val type: String?,
    /** The closed list of values, when there is one. */
    val values: List<String>?,
    val default: String?,
    val minimum: String?,
    /** What dot-engine does with it: `works`, `partial`, `ignored`, `throws` or `removed`. */
    val status: String,
    /** dot-engine's note on the status. */
    val note: String?,
    /** The attribute's entry in dot-engine's documentation, in English. */
    val url: String,
)

/** Where the table comes from. */
data class TableSource(val engineRepo: String, val engineCommit: String, val graphvizTag: String)

private fun JsonElement?.textOrNull(): String? = if (this == null || isJsonNull) null else asString

private fun JsonArray.texts(): List<String> = map { it.asString }

private fun JsonElement?.textsOrNull(): List<String>? = if (this == null || !isJsonArray) null else asJsonArray.texts()

private fun JsonObject.colours(): Map<String, Rgba> = entrySet().associate { (name, channels) ->
    val (red, green, blue, alpha) = channels.asJsonArray.map { it.asInt }
    name to Rgba(red, green, blue, alpha)
}

private fun attributeOf(entry: JsonObject) = AttributeInfo(
    name = entry["name"].asString,
    appliesTo = entry["appliesTo"].asJsonArray.texts().map(DotPlace::of),
    // The file writes the word "all" where every engine reads the attribute.
    engines = entry["engines"].textsOrNull(),
    type = entry["type"].textOrNull(),
    values = entry["values"].textsOrNull(),
    default = entry["default"].textOrNull(),
    minimum = entry["minimum"].textOrNull(),
    status = entry["status"].asString,
    note = entry["note"].textOrNull(),
    url = entry["url"].asString,
)

/**
 * What DOT knows: every attribute with where it applies and what it accepts, and the names of shapes, arrows,
 * styles, engines, compass points and colours. The data is `packages/language/data/dot-table.json`, generated from
 * dot-engine's feature catalogue; the build puts the file into the jar as it is, and the VS Code extension reads
 * the same one. Its shape is checked where it is generated, not here.
 */
class DotTable(
    val license: String,
    val source: TableSource,
    /** The locales, besides English, in which dot-engine's documentation has every page the table links to. */
    val docsLocales: List<String>,
    /** Sorted by name. */
    val attributes: List<AttributeInfo>,
    val shapes: List<String>,
    val arrows: List<String>,
    val styles: List<String>,
    val engines: List<String>,
    val compass: List<String>,
    /** The colour names of the X11 scheme, in lower case, in the order of the file. */
    val x11: Map<String, Rgba>,
    val svg: Map<String, Rgba>,
) {
    private val byName = attributes.associateBy { it.name }

    /** The attribute with exactly this name; DOT attribute names are case-sensitive. */
    fun attribute(name: String): AttributeInfo? = byName[name]

    companion object {
        /** The table in the jar, read once and never changed. */
        val shared: DotTable by lazy { parse(resourceText(RESOURCE)) }

        /** The text of a file the build put into the jar. */
        fun resourceText(path: String): String =
            checkNotNull(DotTable::class.java.getResourceAsStream(path)) { "The plugin's jar lacks $path" }
                .use { it.readBytes().toString(Charsets.UTF_8) }

        fun parse(json: String): DotTable {
            val root = JsonParser.parseString(json).asJsonObject
            val source = root["source"].asJsonObject
            val colors = root["colors"].asJsonObject
            fun names(key: String) = root[key].asJsonArray.texts()
            return DotTable(
                license = root["license"].asString,
                source = TableSource(source["engineRepo"].asString, source["engineCommit"].asString, source["graphvizTag"].asString),
                docsLocales = names("docsLocales"),
                attributes = root["attributes"].asJsonArray.map { attributeOf(it.asJsonObject) },
                shapes = names("shapes"),
                arrows = names("arrows"),
                styles = names("styles"),
                engines = names("engines"),
                compass = names("compass"),
                x11 = colors["x11"].asJsonObject.colours(),
                svg = colors["svg"].asJsonObject.colours(),
            )
        }
    }
}
