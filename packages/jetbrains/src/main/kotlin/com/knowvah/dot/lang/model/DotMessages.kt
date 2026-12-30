// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang.model

import com.google.gson.JsonParser

private const val RESOURCE = "/dot-language/messages.json"
private val PLACEHOLDER = Regex("\\{(\\d+)\\}")

/**
 * The texts both editors show for a check or a fix. They are in `packages/language/data/messages.json`, which the
 * build puts into the jar, so that the VS Code extension and this plugin read the same words.
 */
object DotMessages {
    /** The text of each id, in the order of the file. */
    private val texts: Map<String, String> by lazy { parse(DotTable.resourceText(RESOURCE)) }

    private fun parse(json: String): Map<String, String> =
        JsonParser.parseString(json).asJsonObject.entrySet().associate { (id, entry) -> id to entry.asJsonObject["text"].asString }

    /** The ids of the file, in its order. */
    val ids: List<String> get() = texts.keys.toList()

    /** The text of message [id], with `{0}`, `{1}`, ... replaced by [args]. */
    fun message(id: String, vararg args: String): String {
        val text = requireNotNull(texts[id]) { "Unknown message id \"$id\"" }
        return PLACEHOLDER.replace(text) { match ->
            val digits = match.groupValues[1]
            requireNotNull(digits.toIntOrNull()?.let(args::getOrNull)) { "Message \"$id\" needs argument $digits" }
        }
    }
}
