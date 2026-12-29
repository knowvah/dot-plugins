// SPDX-License-Identifier: MIT
package com.knowvah.dot.preview

import com.google.gson.JsonObject
import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.editor.Document
import com.intellij.openapi.editor.colors.EditorColorsListener
import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.openapi.editor.event.DocumentEvent
import com.intellij.openapi.editor.event.DocumentListener
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.util.messages.Topic
import com.knowvah.dot.DotPlugin
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.engine.EngineChoiceListener
import com.knowvah.dot.settings.DotSettings
import com.knowvah.dot.settings.DotSettingsListener
import com.knowvah.dot.web.Answer
import com.knowvah.dot.web.PageHandle
import com.knowvah.dot.web.bool
import com.knowvah.dot.web.int
import com.knowvah.dot.web.string

private const val TEXT = "text/plain; charset=utf-8"

/**
 * The text of the newest render, served to the page at `/source?id=N`. Only the newest is kept: a page that asks
 * for an older one gets no answer, and by then a newer render is on its way to it.
 *
 * Read from a browser thread and written from the UI thread.
 */
class PreviewSource {
    private var id = 0
    private var text: String? = null

    val newest: Int @Synchronized get() = id

    /** Keeps [text] as the next render. Answers the render's id. */
    @Synchronized
    fun keep(text: String): Int {
        this.text = text
        return ++id
    }

    /** The id of a render with no text behind it: the page will say that it failed. */
    @Synchronized
    fun keepNothing(): Int {
        text = null
        return ++id
    }

    @Synchronized
    fun answer(query: Map<String, String>): Answer? {
        if (query["id"]?.toIntOrNull() != id) return null
        return text?.let { Answer(it.toByteArray(), TEXT) }
    }
}

/** The `render` message of `plans/dot-jetbrains/protocol.md`. */
fun renderMessage(id: Int, engine: String, useCurrentColor: Boolean, timeoutMs: Long): JsonObject = JsonObject().apply {
    addProperty("type", "render")
    addProperty("id", id)
    addProperty("engine", engine)
    addProperty("useCurrentColor", useCurrentColor)
    addProperty("timeoutMs", timeoutMs)
}

fun interface PreviewTimeoutListener {
    fun previewTimedOut(file: VirtualFile)
}

/** The file a preview shows: its project, the file and its text. */
data class PreviewTarget(val project: Project, val file: VirtualFile, val document: Document)

/**
 * Keeps one file's preview current: what `PreviewManager` does in `packages/vscode/src/preview-manager.ts`. It
 * holds no Swing and no browser, so a test drives it with a made-up page.
 *
 * A render is sent when the page starts to listen, [debounce]d after a change to the document, and at once after a
 * change of settings, of this file's engine, or of the theme. The engine, the timeout and the colour setting are
 * read at that moment. Nothing is sent to a page that is hidden or not listening; it catches up when it can.
 *
 * Runs on the UI thread. Dispose it with its editor.
 */
class PreviewController(
    private val target: PreviewTarget,
    private val source: PreviewSource,
    private val page: PageHandle,
    /** Runs the function once the document has been quiet for a while. Asking again drops the one waiting. */
    private val debounce: (run: () -> Unit) -> Unit,
    private val theme: () -> ThemeColors = ::currentTheme,
) : Disposable {
    private val project get() = target.project
    private val file get() = target.file

    private var listening = false
    private var visible = false
    private var owed = true
    private var disposed = false

    /** The colours the page has. */
    private var sentTheme: JsonObject? = null

    /** The text that was being drawn when the page's process ended. It is not drawn again by itself. */
    private var endedOn: String? = null
    private var lastSent: String? = null

    init {
        target.document.addDocumentListener(
            object : DocumentListener {
                override fun documentChanged(event: DocumentEvent) = debounce(::render)
            },
            this,
        )
        // The IDE reports a change of theme on both: its own look, and the editor's colours and font.
        val application = ApplicationManager.getApplication().messageBus.connect(this)
        application.subscribe(DotSettings.CHANGED, DotSettingsListener(::render))
        application.subscribe(LafManagerListener.TOPIC, LafManagerListener { themeChanged() })
        application.subscribe(EditorColorsManager.TOPIC, EditorColorsListener { themeChanged() })
        project.messageBus.connect(this).subscribe(EngineChoice.CHANGED, EngineChoiceListener { if (it == file) render() })
    }

    /** A message from the page. Its `type` is already known to be one of the preview's. */
    fun handle(message: JsonObject) {
        if (disposed) return
        when (message.string("type")) {
            "ready" -> pageListens()
            "rendered" -> rendered(message)
        }
    }

    /** The preview came into view, or went out of it. */
    fun shown(nowVisible: Boolean) {
        visible = nowVisible
        if (visible && owed) render()
    }

    /** The page's process ended, most likely out of memory while drawing. */
    fun crashed() {
        if (disposed) return
        listening = false
        owed = true
        endedOn = lastSent
        page.reload()
    }

    private fun pageListens() {
        listening = true
        sendTheme(themeMessage(theme()))
        render()
    }

    private fun themeChanged() {
        if (disposed || !listening) return
        val now = themeMessage(theme())
        if (now == sentTheme) return
        sendTheme(now)
        render()
    }

    private fun sendTheme(message: JsonObject) {
        sentTheme = message
        page.send(message)
    }

    private fun rendered(message: JsonObject) {
        val newest = message.int("id") == source.newest
        // For someone who turned debug logging on. The name and the outcome only, never the text.
        DotPlugin.LOG.debug("${file.name}: preview ${message.int("id")}, ok ${message.bool("ok")}, timed out ${message.bool("timedOut")}")
        if (newest && message.bool("timedOut") == true) project.messageBus.syncPublisher(TIMED_OUT).previewTimedOut(file)
    }

    private fun render() {
        if (disposed) return
        if (!listening || !visible) {
            owed = true
            return
        }
        owed = false
        val text = target.document.text
        val settings = DotSettings.getInstance()
        // An id with no text behind it makes the page say "Failed to render graph." without starting a worker.
        val id = if (text == endedOn) source.keepNothing() else source.keep(text)
        endedOn = null
        lastSent = text
        page.send(renderMessage(id, EngineChoice.chosen(project, file, text), settings.useCurrentColor, settings.renderTimeoutMs()))
    }

    override fun dispose() {
        disposed = true
    }

    companion object {
        /** Fired on the project's bus when the newest render of a file ran out of time. */
        @Topic.ProjectLevel
        @JvmField
        val TIMED_OUT: Topic<PreviewTimeoutListener> = Topic(PreviewTimeoutListener::class.java, Topic.BroadcastDirection.NONE)
    }
}
