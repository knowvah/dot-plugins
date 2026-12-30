// SPDX-License-Identifier: MIT
package com.knowvah.dot.explorer

import com.google.gson.JsonObject
import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.Disposable
import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.DefaultActionGroup
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.application.ModalityState
import com.intellij.openapi.editor.EditorFactory
import com.intellij.openapi.editor.colors.EditorColorsListener
import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.openapi.editor.event.DocumentEvent
import com.intellij.openapi.editor.event.DocumentListener
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorManager
import com.intellij.openapi.fileEditor.FileEditorState
import com.intellij.openapi.fileEditor.FileEditorStateLevel
import com.intellij.openapi.project.Project
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.util.UserDataHolderBase
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.openapi.vfs.VirtualFileManager
import com.intellij.openapi.vfs.newvfs.BulkFileListener
import com.intellij.openapi.vfs.newvfs.events.VFileContentChangeEvent
import com.intellij.openapi.vfs.newvfs.events.VFileEvent
import com.intellij.util.concurrency.AppExecutorUtil
import com.knowvah.dot.DotPlugin
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.engine.EngineChoiceListener
import com.knowvah.dot.engine.Engines
import com.knowvah.dot.preview.ThemeColors
import com.knowvah.dot.preview.currentTheme
import com.knowvah.dot.settings.DotSettings
import com.knowvah.dot.web.DotBrowser
import com.knowvah.dot.web.Page
import com.knowvah.dot.web.int
import com.knowvah.dot.web.string
import java.awt.BorderLayout
import java.beans.PropertyChangeListener
import javax.swing.JComponent
import javax.swing.JPanel

private const val NANOS_PER_MS = 1e6

/** What a tab's page last said of the file it shows, and of the file's layout. */
data class ExplorerReport(val status: String?, val nodes: Int?, val edges: Int?, val layout: String?, val engine: String?)

/** The report in the last `result` and the last `layout` message. An engine is given only if it is one. */
fun explorerReport(result: JsonObject?, layout: JsonObject?): ExplorerReport {
    val summary = result?.get("result") as? JsonObject
    return ExplorerReport(
        status = summary?.string("status"),
        nodes = summary?.int("nodes"),
        edges = summary?.int("edges"),
        layout = layout?.string("state"),
        engine = layout?.string("engine")?.takeIf(Engines::isBuiltin),
    )
}

/** The file a tab shows, and the project the tab is in. */
class ExplorerTarget(val project: Project, val source: VirtualFile)

private fun themeListeners(controller: ExplorerController, parent: Disposable) {
    // The IDE reports a change of theme on both: its own look, and the editor's colours and font.
    val application = ApplicationManager.getApplication().messageBus.connect(parent)
    application.subscribe(LafManagerListener.TOPIC, LafManagerListener { controller.themeChanged() })
    application.subscribe(EditorColorsManager.TOPIC, EditorColorsListener { controller.themeChanged() })
}

/**
 * Tells [controller] what happens in the IDE to the file its tab shows, until [parent] is disposed: a change of
 * its text, of its engine, and of the IDE's colours.
 *
 * The text is the document's, so a change is a change to the document, and a save is none. A file the IDE holds
 * no whole document of was read from disk, so for it a change is a change on disk.
 */
internal fun listenFor(
    target: ExplorerTarget,
    controller: ExplorerController,
    parent: Disposable,
    tooLarge: (VirtualFile) -> Boolean = ::beyondDocument,
) {
    val source = target.source
    val documents = FileDocumentManager.getInstance()
    themeListeners(controller, parent)
    target.project.messageBus.connect(parent)
        .subscribe(EngineChoice.CHANGED, EngineChoiceListener { if (it == source) controller.engineChanged() })
    EditorFactory.getInstance().eventMulticaster.addDocumentListener(
        object : DocumentListener {
            override fun documentChanged(event: DocumentEvent) {
                if (documents.getFile(event.document) == source) controller.fileChanged()
            }
        },
        parent,
    )
    ApplicationManager.getApplication().messageBus.connect(parent).subscribe(
        VirtualFileManager.VFS_CHANGES,
        object : BulkFileListener {
            override fun after(events: List<VFileEvent>) {
                if (events.none { it is VFileContentChangeEvent && it.file == source }) return
                if (tooLarge(source) || documents.getCachedDocument(source) == null) controller.fileChanged()
            }
        },
    )
}

/**
 * An explorer tab: the large-graph viewer for one file. Thin: the page is `DotBrowser`, the bytes it fetches are
 * `FileVersions`, what is sent to it and when is `ExplorerController`, and `listenFor` tells that what happens.
 */
class ExplorerEditor(private val project: Project, private val tab: ExplorerVirtualFile) : UserDataHolderBase(), FileEditor {
    private val source: VirtualFile get() = tab.source
    private val versions = FileVersions()
    internal val browser = DotBrowser(
        Page.EXPLORER,
        routes = mapOf("/file" to versions::answer),
        onMessage = ::received,
        onCrash = { controller.crashed() },
    )
    private var lastResult: JsonObject? = null

    /** True once the tab has closed. Kept here: the platform's own answer to that question is deprecated. */
    @Volatile
    internal var isDisposed = false
        private set
    private var lastLayout: JsonObject? = null
    internal val controller: ExplorerController = ExplorerController(Host(), versions, browser)

    /** What the page last reported. Read by the smoke run. */
    val report: ExplorerReport get() = explorerReport(lastResult, lastLayout)

    /** Whether the last change of engine left the file as it was, because it has positions of its own. */
    val keptOwnPositions: Boolean get() = controller.keptOwnPositions

    /** The page, under a toolbar with Select Layout Engine: VS Code has that button in the panel's title bar. */
    private val panel = JPanel(BorderLayout()).apply {
        val actions = ActionManager.getInstance()
        val toolbar = actions.createActionToolbar(TOOLBAR_PLACE, DefaultActionGroup(actions.getAction(SELECT_ENGINE_ID)), true)
        toolbar.targetComponent = this
        add(toolbar.component, BorderLayout.NORTH)
        add(browser.component, BorderLayout.CENTER)
    }

    init {
        Disposer.register(this, browser)
        Disposer.register(this, controller)
        listenFor(ExplorerTarget(project, source), controller, this)
    }

    /** A message from the page. */
    internal fun received(message: JsonObject) {
        when (message.string("type")) {
            "result" -> lastResult = message
            "layout" -> lastLayout = message
        }
        controller.handle(message)
    }

    /**
     * Reads the file and hands it to [use] on the UI thread, where the engine is asked for. A large file takes
     * seconds to read and to encode, so that happens on another thread; what arrives after the tab has closed is
     * dropped.
     */
    internal fun read(use: (Loaded?) -> Unit) {
        AppExecutorUtil.getAppExecutorService().execute {
            val read = readFile(source)
            ApplicationManager.getApplication().invokeLater(
                { use(read?.let { withEngine(project, source, it) }) },
                ModalityState.any(),
            ) { isDisposed }
        }
    }

    private inner class Host : ExplorerHost {
        override val name: String get() = source.name

        override fun read(use: (Loaded?) -> Unit) = this@ExplorerEditor.read(use)

        override fun log(line: LogLine) = if (line.isError) DotPlugin.LOG.warn(line.text) else DotPlugin.LOG.info(line.text)

        override fun now(): Double = System.nanoTime() / NANOS_PER_MS

        override fun theme(): ThemeColors = currentTheme()

        override fun corner(): String? = DotSettings.getInstance().controlsCorner

        override fun keepCorner(corner: String) {
            DotSettings.getInstance().controlsCorner = corner
        }

        override fun title(text: String) {
            tab.title = text
            FileEditorManager.getInstance(project).updateFilePresentation(tab)
        }

        override fun couldNotOpen() = tellCouldNotOpen(project)
    }

    override fun getComponent(): JComponent = panel

    override fun getPreferredFocusedComponent(): JComponent = browser.component

    override fun getName(): String = NAME

    override fun getFile(): VirtualFile = tab

    override fun setState(state: FileEditorState) = Unit

    override fun getState(level: FileEditorStateLevel): FileEditorState = FileEditorState.INSTANCE

    /** The explorer only shows the file. */
    override fun isModified(): Boolean = false

    override fun isValid(): Boolean = true

    override fun addPropertyChangeListener(listener: PropertyChangeListener) = Unit

    override fun removePropertyChangeListener(listener: PropertyChangeListener) = Unit

    override fun dispose() {
        isDisposed = true
    }

    companion object {
        const val NAME = "DOT Explorer"
        const val TOOLBAR_PLACE = "DotExplorerToolbar"

        /** The id of Select Layout Engine in `plugin.xml`. */
        const val SELECT_ENGINE_ID = "com.knowvah.dot.SelectEngine"
    }
}
