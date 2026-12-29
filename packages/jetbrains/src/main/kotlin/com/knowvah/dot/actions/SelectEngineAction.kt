// SPDX-License-Identifier: MIT
package com.knowvah.dot.actions

import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.ex.ActionUtil
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditorManager
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.TextEditorWithPreview.Layout
import com.intellij.openapi.project.DumbAwareAction
import com.intellij.openapi.project.Project
import com.intellij.openapi.ui.popup.JBPopup
import com.intellij.openapi.ui.popup.JBPopupFactory
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.ui.ColoredListCellRenderer
import com.intellij.ui.SimpleTextAttributes
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.engine.Engines
import com.knowvah.dot.explorer.ExplorerService
import com.knowvah.dot.explorer.ExplorerVirtualFile
import com.knowvah.dot.explorer.tellOwnPositions
import javax.swing.JList

/** One line of the list. */
data class EngineItem(val engine: String, val current: Boolean)

/** The 11 engines in VS Code's order, the one in use marked. */
fun engineItems(current: String): List<EngineItem> = Engines.BUILTIN.map { EngineItem(it, it == current) }

fun engineHint(fileName: String): String = "Layout engine for $fileName"

fun engineButtonText(engine: String): String = "Engine: $engine"

/** A pick shows the preview, as VS Code opens it: a split editor that shows the source only gets both. */
fun layoutAfterPick(layout: Layout?): Layout? = if (layout == Layout.SHOW_EDITOR) Layout.SHOW_EDITOR_AND_PREVIEW else layout

/** The file a pick is for, and whether the pick is made in its explorer tab. */
private class Target(val file: VirtualFile, val explored: Boolean)

private class EngineRenderer : ColoredListCellRenderer<EngineItem>() {
    override fun customizeCellRenderer(list: JList<out EngineItem>, value: EngineItem, index: Int, selected: Boolean, hasFocus: Boolean) {
        append(value.engine)
        if (value.current) append("  ${SelectEngineAction.CURRENT}", SimpleTextAttributes.GRAYED_ATTRIBUTES)
    }
}

/**
 * Select Layout Engine: picks the engine that lays one DOT file out, as `selectEngine` in
 * `packages/vscode/src/preview-manager.ts`. The preview and the explorer hear of it through `EngineChoice.CHANGED`.
 *
 * Registered in `plugin.xml` with no file: it then works on the DOT file of the selected editor, or on the file an
 * explorer tab shows, under its own name. Made for one file ([shownFor]) it is that file's toolbar button, and
 * reads `Engine: <name>`.
 */
class SelectEngineAction(private val shownFor: VirtualFile? = null) : DumbAwareAction(TITLE) {
    // The text of the button comes from the document and the remembered choices, neither of which needs the UI thread.
    override fun getActionUpdateThread(): ActionUpdateThread = ActionUpdateThread.BGT

    /** A DOT file's own editor, or an explorer tab, which stands for its source file. */
    private fun targetOf(event: AnActionEvent): Target? {
        val shown = shownFile(event, shownFor) ?: return null
        if (shown is ExplorerVirtualFile) return shown.source.takeIf { it.isValid }?.let { Target(it, explored = true) }
        return shown.takeIf { it.isDotSource() }?.let { Target(it, explored = false) }
    }

    private fun textOf(file: VirtualFile): CharSequence = FileDocumentManager.getInstance().getDocument(file)?.immutableCharSequence ?: ""

    override fun update(event: AnActionEvent) {
        val project = event.project
        val file = targetOf(event)?.file
        event.presentation.isEnabledAndVisible = project != null && file != null
        event.presentation.putClientProperty(ActionUtil.SHOW_TEXT_IN_TOOLBAR, true)
        if (project == null || file == null || shownFor == null) return
        event.presentation.text = engineButtonText(EngineChoice.chosen(project, file, textOf(file)))
        event.presentation.description = TITLE
    }

    override fun actionPerformed(event: AnActionEvent) {
        val project = event.project ?: return
        val target = targetOf(event) ?: return
        val popup = popup(project, target.file, target.explored)
        val button = event.inputEvent?.component
        if (event.isFromActionToolbar && button != null) popup.showUnderneathOf(button) else popup.showInBestPositionFor(event.dataContext)
    }

    /** The list for [file], not yet shown. [explored]: the pick is made in the file's explorer tab, see [choose]. */
    internal fun popup(project: Project, file: VirtualFile, explored: Boolean = false): JBPopup {
        val items = engineItems(EngineChoice.chosen(project, file, textOf(file)))
        return JBPopupFactory.getInstance().createPopupChooserBuilder(items)
            .setTitle(TITLE)
            .setAdText(engineHint(file.name))
            .setRenderer(EngineRenderer())
            .setNamerForFiltering { it.engine }
            .setSelectedValue(items.first { it.current }, true)
            .setItemChosenCallback { choose(project, file, it.engine, explored) }
            .createPopup()
    }

    /**
     * The user picked [engine]: remember it, or forget the old pick when this is the file's own engine. As
     * `selectEngine` in `packages/vscode/src/extension.ts`: a pick made in an explorer tab ([explored]) says so
     * when the explorer keeps the file's own positions; a pick made anywhere else shows the preview.
     */
    fun choose(project: Project, file: VirtualFile, engine: String, explored: Boolean = false) {
        EngineChoice.pick(project, file, textOf(file), engine)
        if (explored) {
            if (ExplorerService.getInstance(project).keptOwnPositions(file)) tellOwnPositions(project)
            return
        }
        val split = FileEditorManager.getInstance(project).getSelectedEditor(file) as? TextEditorWithPreview ?: return
        val layout = layoutAfterPick(split.getLayout())
        if (layout != null && layout != split.getLayout()) split.setLayout(layout)
    }

    companion object {
        const val TITLE = "Select Layout Engine"
        const val CURRENT = "current"
    }
}
