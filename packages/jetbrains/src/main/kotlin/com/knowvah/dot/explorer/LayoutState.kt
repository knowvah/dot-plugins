// SPDX-License-Identifier: MIT
package com.knowvah.dot.explorer

import com.google.gson.JsonObject
import com.knowvah.dot.engine.Engines
import com.knowvah.dot.web.string

/** How often in a row opening a file may end the page's process before the file is left alone. */
private const val ENDS_ALLOWED = 2

/**
 * A process that ends this soon after a file was drawn is taken to have ended over that file, as one that ends
 * while the file is opened: the page says the file is ready and draws it, and drawing can end the process too.
 */
private const val SETTLED_MS = 5_000.0

/** As `layout-service.ts` of the VS Code extension says it, but for the name of the command. */
fun outOfMemory(engine: String): String =
    "The $engine layout ran out of memory. Another engine may manage it: use Select Layout Engine."

/**
 * What one explorer tab knows about the layout of the file it shows: `createPanelLayout` of
 * `packages/vscode/src/explorer-layout.ts`, without the layout itself, which the page runs. It is fed the page's
 * `layout` and `result` messages, each `open` that is sent, and the end of the page's process.
 *
 * A layout that runs out of memory ends the page's process and says nothing, so "the process ended while a layout
 * ran" is taken to mean that.
 *
 * [now] is the time in milliseconds, from any start.
 */
class LayoutState(private val name: String, private val now: () -> Double) {
    /** The engine that placed, or is placing, the nodes of the file now shown. */
    private var engine: String? = null

    /** The engine of a layout that has started and not ended. */
    private var running: String? = null

    /** The engine whose layout ended the process, until the next `open`. */
    private var ranOut: String? = null

    /** Sent an `open` that has no `result` yet. */
    private var opening = false

    /** When the `result` of the last `open` came. Null while opening, and once the process has ended. */
    private var drawnAt: Double? = null

    /** The process ends in a row that came while the file was opened, or just after it was drawn. */
    private var earlyEnds = 0

    /** Whether the file now shown had no positions of its own. */
    var wasNeeded = false
        private set

    /** The tab's title: with the engine, if one placed the nodes. As `titleOf` in `explorer-panel.ts`. */
    val title: String get() = ExplorerVirtualFile.TITLE_PREFIX + name + engine?.let { " ($it)" }.orEmpty()

    /**
     * False once opening the file, or drawing it, has ended the page's process twice in a row: a third try would do
     * the same, and so would every one after it.
     */
    val mayOpen: Boolean get() = earlyEnds < ENDS_ALLOWED

    /** The file was drawn, and its page has lived on for a while since. */
    private fun settled(): Boolean = drawnAt?.let { now() - it >= SETTLED_MS } == true

    /**
     * An `open` with [engine] is being sent. Answers its `layoutProblem`: the out-of-memory sentence, if the last
     * layout by this engine ended the process. Said once, so that Reload tries again.
     */
    fun opened(engine: String): String? {
        val problem = ranOut?.takeIf { it == engine }?.let(::outOfMemory)
        if (settled()) earlyEnds = 0
        drawnAt = null
        ranOut = null
        this.engine = null
        running = null
        opening = true
        // With a problem to report the file is known to need a layout, and the page will not start one.
        wasNeeded = problem != null
        return problem
    }

    /** A `layout` message. An engine the page names is used only if it is one of the engines. */
    fun layout(message: JsonObject) {
        val named = message.string("engine")?.takeIf(Engines::isBuiltin)
        if (message.string("state") == "started") {
            wasNeeded = true
            running = named
            engine = named ?: engine
        } else {
            running = null
        }
    }

    /** A `result` message: the open has ended, one way or another. */
    fun result(message: JsonObject) {
        opening = false
        drawnAt = now()
        val status = (message.get("result") as? JsonObject)?.string("status")
        if (status == "needs-layout") wasNeeded = true
    }

    /** The page's process ended. Answers the engine whose layout was running, if one was. */
    fun processEnded(): String? {
        val during = running
        val early = opening || (drawnAt != null && !settled())
        when {
            during != null -> ranOut = during
            early -> earlyEnds++
            settled() -> earlyEnds = 0
        }
        running = null
        opening = false
        drawnAt = null
        return during
    }
}
