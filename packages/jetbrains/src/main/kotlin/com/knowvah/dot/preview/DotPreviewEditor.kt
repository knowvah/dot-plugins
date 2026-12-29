// SPDX-License-Identifier: MIT
package com.knowvah.dot.preview

import com.google.gson.JsonObject
import com.intellij.openapi.editor.Document
import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorState
import com.intellij.openapi.fileEditor.FileEditorStateLevel
import com.intellij.openapi.project.Project
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.util.UserDataHolderBase
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.util.Alarm
import com.intellij.util.ui.update.Activatable
import com.intellij.util.ui.update.UiNotifyConnector
import com.knowvah.dot.web.DotBrowser
import com.knowvah.dot.web.Page
import com.knowvah.dot.web.bool
import com.knowvah.dot.web.int
import com.knowvah.dot.web.string
import java.beans.PropertyChangeListener
import javax.swing.JComponent

/** What the page said of the newest render. */
data class PreviewReport(val ok: Boolean, val timedOut: Boolean)

/** The report in a `rendered` message, if it is about render [newest]. A field the page left out counts as false. */
fun previewReport(rendered: JsonObject?, newest: Int): PreviewReport? {
    if (rendered == null || rendered.int("id") != newest) return null
    return PreviewReport(ok = rendered.bool("ok") == true, timedOut = rendered.bool("timedOut") == true)
}

/**
 * The preview half of a DOT file's split editor: the drawing beside the source. Thin: the page is `DotBrowser`,
 * and what is sent to it and when is `PreviewController`.
 */
class DotPreviewEditor(project: Project, private val virtualFile: VirtualFile, document: Document) :
    UserDataHolderBase(), FileEditor {
    private val alarm = Alarm(Alarm.ThreadToUse.SWING_THREAD, this)
    private val source = PreviewSource()
    private val browser = DotBrowser(
        Page.PREVIEW,
        routes = mapOf("/source" to source::answer),
        onMessage = ::received,
        onCrash = { controller.crashed() },
    )
    private var lastRendered: JsonObject? = null
    private val controller: PreviewController =
        PreviewController(PreviewTarget(project, virtualFile, document), source, browser, ::debounce)

    init {
        Disposer.register(this, browser)
        Disposer.register(this, controller)
        val inView = object : Activatable {
            override fun showNotify() = controller.shown(true)

            override fun hideNotify() = controller.shown(false)
        }
        Disposer.register(this, UiNotifyConnector.installOn(browser.component, inView))
    }

    /** A message from the page. */
    internal fun received(message: JsonObject) {
        if (message.string("type") == "rendered") lastRendered = message
        controller.handle(message)
    }

    /** Whether the newest render is drawn, as its page reported. Null while it has not. Read by the smoke run. */
    val report: PreviewReport? get() = previewReport(lastRendered, source.newest)

    // Cancel first: the point is one render after typing stops, not one for each key, each late by the same time.
    private fun debounce(run: () -> Unit) {
        alarm.cancelAllRequests()
        alarm.addRequest(run, DEBOUNCE_MS)
    }

    override fun getComponent(): JComponent = browser.component

    override fun getPreferredFocusedComponent(): JComponent = browser.component

    override fun getName(): String = NAME

    override fun getFile(): VirtualFile = virtualFile

    override fun setState(state: FileEditorState) = Unit

    override fun getState(level: FileEditorStateLevel): FileEditorState = FileEditorState.INSTANCE

    /** The text editor owns the document; this side only shows it. */
    override fun isModified(): Boolean = false

    override fun isValid(): Boolean = virtualFile.isValid

    override fun addPropertyChangeListener(listener: PropertyChangeListener) = Unit

    override fun removePropertyChangeListener(listener: PropertyChangeListener) = Unit

    override fun dispose() = Unit

    companion object {
        const val NAME = "DOT Preview"

        /** As `DEBOUNCE_MS` in `packages/vscode/src/preview-manager.ts`. */
        const val DEBOUNCE_MS = 200
    }
}
