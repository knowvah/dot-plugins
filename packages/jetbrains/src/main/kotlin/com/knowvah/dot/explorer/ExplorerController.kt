// SPDX-License-Identifier: MIT
package com.knowvah.dot.explorer

import com.google.gson.JsonObject
import com.intellij.openapi.Disposable
import com.knowvah.dot.preview.ThemeColors
import com.knowvah.dot.preview.themeMessage
import com.knowvah.dot.web.Answer
import com.knowvah.dot.web.PageHandle
import com.knowvah.dot.web.int
import com.knowvah.dot.web.string

private const val BYTES = "application/octet-stream"

/**
 * The bytes of the newest `open`, served to the page at `/file?v=N`. Only the newest is kept: a large file is held
 * once, and a page that asks for an older version gets no answer, because a newer `open` is on its way to it.
 *
 * Read from a browser thread and written from the UI thread.
 */
class FileVersions {
    private var version = 0
    private var bytes: ByteArray? = null

    /** Keeps [bytes] as the next version, in place of the one before. Answers the version. */
    @Synchronized
    fun keep(bytes: ByteArray): Int {
        this.bytes = bytes
        return ++version
    }

    /** Lets the bytes go. No version has an answer until the next [keep]. */
    @Synchronized
    fun release() {
        bytes = null
    }

    @Synchronized
    fun answer(query: Map<String, String>): Answer? {
        val held = bytes ?: return null
        return if (query["v"] == version.toString()) Answer(held, BYTES) else null
    }
}

/** A file as the explorer shows it: its bytes, and the engine that lays it out if it has no positions. */
class Loaded(val bytes: ByteArray, val engine: String)

/** What the controller needs of the IDE. A test stands in for it. */
interface ExplorerHost {
    /** The file's name, for the log and the tab's title. */
    val name: String

    /** Reads the file off the UI thread, then calls [use] on it: with null if the file could not be read. */
    fun read(use: (Loaded?) -> Unit)

    fun log(line: LogLine)

    /** Milliseconds, from a clock that only goes forward. */
    fun now(): Double

    fun theme(): ThemeColors

    /** Where the user last put the on-screen controls, for all files. */
    fun corner(): String?

    fun keepCorner(corner: String)

    /** Shows [text] as the tab's title. */
    fun title(text: String)

    /** Tells the user that the file could not be read, so the tab stays empty. */
    fun couldNotOpen()
}

/** What a file's `open` says besides its version. */
class OpenDetails(val engine: String, val controlsCorner: String? = null, val layoutProblem: String? = null)

/** The `open` message of `plans/dot-jetbrains/protocol.md`. */
fun openMessage(version: Int, details: OpenDetails): JsonObject = JsonObject().apply {
    addProperty("type", "open")
    addProperty("version", version)
    addProperty("engine", details.engine)
    details.controlsCorner?.let { addProperty("controlsCorner", it) }
    details.layoutProblem?.let { addProperty("layoutProblem", it) }
}

private val CHANGED = JsonObject().apply { addProperty("type", "changed") }

/** As `ControlsCorner` in `packages/explorer/src/types.ts`. */
private val CORNERS = setOf("bottom-right", "bottom-left", "top-left", "top-right")

/**
 * Keeps one explorer tab's page supplied: what a panel does in `packages/vscode/src/explorer-panel.ts`. It holds no
 * Swing and no browser, so a test drives it with a made-up page.
 *
 * When the page starts to listen it gets the IDE's colours, and the file is read; when the bytes are there they
 * become a version and the page is told to open it. The same happens when the user presses Reload, and when the
 * engine changes for a file that has no positions of its own. What the page reports back becomes one log line each.
 *
 * Runs on the UI thread. Dispose it with its editor.
 */
class ExplorerController(
    private val host: ExplorerHost,
    private val versions: FileVersions,
    private val page: PageHandle,
) : Disposable {
    private val layout = LayoutState(host.name, host::now)
    private var disposed = false
    private var listening = false

    /** How many reads were asked for. A read that ends after a newer one was asked for is dropped. */
    private var reads = 0

    /** A read is under way, so an `open` is about to be sent. */
    private var reading = false

    /** The file changed since the newest read began. The page is told once. */
    private var changed = false

    /** When the newest `open` was sent. */
    private var openedAt = 0.0

    /** The colours the page has. */
    private var sentTheme: JsonObject? = null
    private var shownTitle: String? = null

    /** Whether the last change of engine left the file as it was, because it has positions of its own. */
    var keptOwnPositions = false
        private set

    /** A message from the page. Its `type` is already known to be one of the explorer's. */
    fun handle(message: JsonObject) {
        if (disposed) return
        when (message.string("type")) {
            "ready" -> pageListens()
            "reload" -> if (listening) open()
            "controls-moved" -> message.string("corner")?.takeIf { it in CORNERS }?.let(host::keepCorner)
            else -> report(message)
        }
    }

    /** What the page says about the file: each is one line in the log, or none. */
    private fun report(message: JsonObject) {
        when (message.string("type")) {
            "received" -> received(message)
            "result" -> {
                layout.result(message)
                host.log(describeResult(host.name, message))
            }
            "layout" -> {
                layout.layout(message)
                showTitle()
                describeLayout(host.name, message)?.let(host::log)
            }
            "failed" -> host.log(describeFailed(host.name, message))
            "violation" -> host.log(describeViolation(host.name, message))
        }
    }

    /** The IDE's look, or the editor's colours, changed. */
    fun themeChanged() {
        if (disposed || !listening) return
        val now = themeMessage(host.theme())
        if (now != sentTheme) sendTheme(now)
    }

    /** The file's text changed. The page offers to load it again; it is told once for each text it has. */
    fun fileChanged() {
        if (disposed || !listening || changed) return
        changed = true
        // A read that is under way may or may not have the change: the page is told once its `open` is out.
        if (!reading) page.send(CHANGED)
    }

    /**
     * The engine for this file was picked or cleared. Answers whether the file is laid out again: not if it has
     * positions of its own. As `engineChanged` in `explorer-panel.ts`.
     */
    fun engineChanged(): Boolean {
        if (disposed) return false
        keptOwnPositions = !layout.wasNeeded
        if (layout.wasNeeded && listening) open()
        return layout.wasNeeded
    }

    /**
     * The page's process ended: by a layout that ran out of memory, or by anything else, in this page or in
     * another that shares the process. The page is loaded again, and opens the file when it listens.
     */
    fun crashed() {
        if (disposed) return
        listening = false
        val name = host.name
        layout.processEnded()?.let { host.log(LogLine("$name: the $it layout ended: out of memory", isError = true)) }
        if (!layout.mayOpen) host.log(LogLine("$name: $ENDED_TWICE", isError = true))
        page.reload()
    }

    private fun pageListens() {
        listening = true
        sendTheme(themeMessage(host.theme()))
        if (layout.mayOpen) open()
    }

    private fun sendTheme(message: JsonObject) {
        sentTheme = message
        page.send(message)
    }

    private fun showTitle() {
        val title = layout.title
        if (title == shownTitle) return
        shownTitle = title
        host.title(title)
    }

    private fun open() {
        val asked = ++reads
        reading = true
        changed = false
        host.read { loaded -> if (!disposed && asked == reads) show(loaded) }
    }

    private fun show(loaded: Loaded?) {
        reading = false
        if (loaded == null) {
            host.log(LogLine("${host.name}: could not be read", isError = true))
            host.couldNotOpen()
            return
        }
        val version = versions.keep(loaded.bytes)
        val problem = layout.opened(loaded.engine)
        showTitle()
        openedAt = host.now()
        page.send(openMessage(version, OpenDetails(loaded.engine, host.corner(), problem)))
        if (changed) page.send(CHANGED)
    }

    private fun received(message: JsonObject) {
        val byteLength = message.int("byteLength") ?: return
        host.log(describeReceived(host.name, byteLength.toLong(), host.now() - openedAt))
    }

    override fun dispose() {
        disposed = true
        versions.release()
    }

    companion object {
        const val ENDED_TWICE =
            "the explorer's page ended twice while it opened this file or just after, so it is not opened again. " +
                "Close the tab to try again."
    }
}
