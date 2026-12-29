package com.knowvah.dot.smoke

import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.knowvah.dot.explorer.ExplorerReport
import com.knowvah.dot.preview.PreviewReport
import java.util.Locale

/** How a check ended. [detail] is made of numbers and of words chosen here, never of a file's text. */
data class Verdict(val ok: Boolean, val detail: String, val skipped: Boolean = false)

/** A check that was not run. It does not fail the run. */
fun skipped(reason: String) = Verdict(ok = true, detail = reason, skipped = true)

data class CheckResult(val name: String, val verdict: Verdict)

/** What an explorer tab must report. No [layout] means none may have run: the file's own positions are kept. */
data class ExplorerExpectation(val nodes: Int, val edges: Int, val layout: String? = null, val engine: String? = null)

private const val READY = "ready"
private const val NEEDS_LAYOUT = "needs-layout"
private val LAYOUT_ENDED_BADLY = setOf("failed", "cancelled")

/** Null while the page has not reported the newest render. */
fun judgePreview(expectOk: Boolean, report: PreviewReport?): Verdict? {
    report ?: return null
    return Verdict(report.ok == expectOk, "ok ${report.ok}, timed out ${report.timedOut}")
}

/** Null while the file is still being opened or laid out; after that, whether it is drawn. */
fun isReady(report: ExplorerReport): Boolean? {
    val waiting = report.status == null || report.status == NEEDS_LAYOUT
    if (waiting && report.layout !in LAYOUT_ENDED_BADLY) return null
    return report.status == READY
}

/** Null while the file is still being opened or laid out. */
fun judgeExplorer(expected: ExplorerExpectation, report: ExplorerReport): Verdict? {
    val ready = isReady(report) ?: return null
    val asExpected = ready && ExplorerExpectation(report.nodes ?: -1, report.edges ?: -1, report.layout, report.engine) == expected
    return Verdict(asExpected, describe(report))
}

/** The Markdown fixture has one `dot` code block. Null while the preview holds no drawing yet. */
fun judgeDiagrams(count: Int?): Verdict? = when (count) {
    null, 0 -> null
    1 -> Verdict(true, "1 diagram drawn")
    else -> Verdict(false, "$count diagrams drawn, 1 expected")
}

/** What a graph must manage: `docs/dot-explorer/design.md`, "Targets". */
data class SpeedTarget(val firstViewMs: Long, val fps: Int)

/** What the page measured while it was panned and zoomed. Without numbers: the pan could not be driven. */
data class Pan(val fps: Double?, val slowest1PercentMs: Double?)

const val PAN_LINE = "DOT_SMOKE_PAN"

/** The pan in a line of the page's console, if the line is the probe's: `DOT_SMOKE_PAN <fps> <ms>` or `DOT_SMOKE_PAN failed`. */
fun panFrom(consoleLine: String): Pan? {
    if (!consoleLine.startsWith("$PAN_LINE ")) return null
    val numbers = consoleLine.removePrefix("$PAN_LINE ").split(' ').map { it.toDoubleOrNull() }
    return if (numbers.size == 2 && null !in numbers) Pan(numbers[0], numbers[1]) else Pan(null, null)
}

/**
 * A display of 60 Hz draws 59.94 frames a second at its best, so the rate counts as the whole number it rounds to.
 */
fun judgeSpeed(target: SpeedTarget, firstViewMs: Long, pan: Pan): Verdict {
    val firstView = "first view $firstViewMs ms of ${target.firstViewMs}"
    val fps = pan.fps ?: return Verdict(false, "$firstView, the pan could not be driven")
    val ok = firstViewMs <= target.firstViewMs && Math.round(fps) >= target.fps
    return Verdict(ok, "$firstView, ${"%.1f".format(Locale.ROOT, fps)} fps of ${target.fps}, slowest 1% of frames ${pan.slowest1PercentMs} ms")
}

fun describe(report: ExplorerReport): String {
    val parts = mutableListOf(report.status ?: "no result")
    report.nodes?.let { parts += "$it nodes" }
    report.edges?.let { parts += "$it edges" }
    parts += if (report.layout == null) "no layout" else "layout ${report.layout} with ${report.engine ?: "an unknown engine"}"
    return parts.joinToString(", ")
}

/** The result file. A run passes when at least one check ran and none failed. */
fun resultJson(results: List<CheckResult>): String {
    val checks = JsonArray()
    for (result in results) {
        checks.add(
            JsonObject().apply {
                addProperty("name", result.name)
                addProperty("ok", result.verdict.ok)
                addProperty("skipped", result.verdict.skipped)
                addProperty("detail", result.verdict.detail)
            },
        )
    }
    return JsonObject().apply {
        addProperty("passed", results.any { !it.verdict.skipped } && results.all { it.verdict.ok })
        add("checks", checks)
    }.toString()
}
