// SPDX-License-Identifier: MIT
/**
 * What the explorer writes to the IDE's log: the lines of the VS Code extension's "DOT Explorer" output channel
 * (`packages/vscode/src/explorer-panel.ts`, `explorer-layout.ts`), made here from what the page reports.
 *
 * A line holds a file's name and facts about it: sizes, counts, times, engine names. Never a path, and never
 * anything of the file's contents. What a page sends is not trusted to keep to that, so only numbers and known
 * words are taken from it; the two free texts a page can send are cut short and kept on one line.
 */
package com.knowvah.dot.explorer

import com.google.gson.JsonObject
import com.knowvah.dot.engine.Engines
import com.knowvah.dot.web.int
import com.knowvah.dot.web.string
import java.math.BigDecimal
import java.math.RoundingMode

/** One line for the log. An error line is written at the error level, as VS Code's `log.error`. */
data class LogLine(val text: String, val isError: Boolean = false)

private const val BYTES_PER_MB = 1e6
private const val MS_PER_SECOND = 1000.0
private const val FREE_TEXT_LIMIT = 200
private val LAYOUT_PROBLEMS = setOf("out of time", "stopped unexpectedly", "failed")
private val LINE_ENDS = Regex("[\\r\\n\\u2028\\u2029]+")

/**
 * JavaScript's `toFixed`: the number as it really is in binary, rounded half up. `String.format` rounds the
 * shortest decimal that names the number instead, and so says 1.0 where VS Code says 0.9 for 0.95.
 */
internal fun toFixed(value: Double, digits: Int): String =
    BigDecimal(value).setScale(digits, RoundingMode.HALF_UP).toPlainString()

/** A page's own words, for a line: one line, and not long enough to carry a file. */
private fun freeText(text: String): String {
    val oneLine = text.replace(LINE_ENDS, " ")
    return if (oneLine.length > FREE_TEXT_LIMIT) "${oneLine.take(FREE_TEXT_LIMIT)}..." else oneLine
}

/** The engine a page names, if it is one. */
private fun JsonObject.engine(): String? = string("engine")?.takeIf(Engines::isBuiltin)

/** `ms` from Kotlin's `open` to the page's `received`. */
fun describeReceived(name: String, byteLength: Long, ms: Double): LogLine =
    LogLine("$name: sent ${toFixed(byteLength / BYTES_PER_MB, 1)} MB in ${toFixed(ms, 0)} ms")

private fun resultText(result: JsonObject): String? {
    val nodes = result.int("nodes")
    return when (result.string("status")) {
        "ready" -> result.int("edges")?.let { edges -> nodes?.let { "ready, $nodes nodes, $edges edges" } }
        "needs-layout" -> result.int("positioned")?.let { positioned ->
            nodes?.let { "needs a layout, $positioned of $nodes nodes have positions" }
        }
        "cancelled" -> "cancelled"
        else -> null
    }
}

private fun errorText(result: JsonObject): String {
    val line = result.int("line")
    val column = result.int("column")
    return if (line == null || column == null) "error, see the panel" else "error, line $line, column $column"
}

/** For a `result` message. An error's own text never comes: the page leaves it out, and nothing here reads it. */
fun describeResult(name: String, message: JsonObject): LogLine {
    val result = message.get("result")?.takeIf { it.isJsonObject }?.asJsonObject
    if (result?.string("status") == "error") return LogLine("$name: ${errorText(result)}", isError = true)
    val text = result?.let(::resultText) ?: return LogLine("$name: sent a result that was not understood", isError = true)
    return LogLine("$name: $text")
}

/** For a `layout` message. Null for a start and a cancel, which VS Code does not log either. */
fun describeLayout(name: String, message: JsonObject): LogLine? {
    val engine = message.engine()
    return when (message.string("state")) {
        "done" -> {
            val took = message.int("ms")?.let { " in ${toFixed(it / MS_PER_SECOND, 1)} s" }.orEmpty()
            LogLine("$name: laid out with ${engine ?: "an unknown engine"}$took")
        }
        "failed" -> {
            val problem = message.string("problem")?.takeIf { it in LAYOUT_PROBLEMS } ?: "failed"
            LogLine("$name: the ${engine?.let { "$it " }.orEmpty()}layout ended: $problem", isError = true)
        }
        else -> null
    }
}

/** For a `violation` message: the page's own content policy blocked something. */
fun describeViolation(name: String, message: JsonObject): LogLine {
    val blocked = message.string("blocked")?.let(::freeText) ?: "something"
    val directive = message.string("directive")?.let(::freeText) ?: "an unknown rule"
    return LogLine("$name: the content policy blocked $blocked ($directive)", isError = true)
}

/** For a `failed` message: a failure after opening, such as a lost WebGL context. */
fun describeFailed(name: String, message: JsonObject): LogLine =
    LogLine("$name: ${message.string("message")?.let(::freeText) ?: "failed"}", isError = true)
