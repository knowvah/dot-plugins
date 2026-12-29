// SPDX-License-Identifier: MIT
package com.knowvah.dot.actions

import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.actionSystem.PlatformCoreDataKeys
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
import com.knowvah.dot.lang.DotFiles
import javax.swing.JList

/** One line of the list. */
data class EngineItem(val engine: String, val current: Boolean)

/** The 11 engines in VS Code's order, the one in use marked. */
fun engineItems(current: String): List<EngineItem> = Engines.BUILTIN.map { EngineItem(it, it == current) }

fun engineHint(fileName: String): String = "Layout engine for $fileName"

fun engineButtonText(engine: String): String = "Engine: $engine"

/** A pick shows the preview, as VS Code opens it: a split editor that shows the source only gets both. */
fun layoutAfterPick(layout: Layout?): Layout? = if (layout == Layout.SHOW_EDITOR) Layout.SHOW_EDITOR_AND_PREVIEW else layout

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
 * Registered in `plugin.xml` with no file: it then works on the DOT file of the selected editor, under its own
 * name. Made for one file ([shownFor]) it is that file's toolbar button, and reads `Engine: <name>`.
 */
class SelectEngineAction(private val shownFor: VirtualFile? = null) : DumbAwareAction(TITLE) {
    // The text of the button comes from the document and the remembered choices, neither of which needs the UI thread.
    override fun getActionUpdateThread(): ActionUpdateThread = ActionUpdateThread.BGT

    private fun fileOf(event: AnActionEvent): VirtualFile? {
        val file = shownFor ?: event.getData(PlatformCoreDataKeys.FILE_EDITOR)?.file ?: event.getData(CommonDataKeys.VIRTUAL_FILE)
        return file?.takeIf { it.isValid && DotFiles.isDot(it) }
    }

    private fun textOf(file: VirtualFile): CharSequence = FileDocumentManager.getInstance().getDocument(file)?.immutableCharSequence ?: ""

    override fun update(event: AnActionEvent) {
        val project = event.project
        val file = fileOf(event)
        event.presentation.isEnabledAndVisible = project != null && file != null
        if (project == null || file == null || shownFor == null) return
        event.presentation.text = engineButtonText(EngineChoice.chosen(project, file, textOf(file)))
        event.presentation.description = TITLE
        event.presentation.putClientProperty(ActionUtil.SHOW_TEXT_IN_TOOLBAR, true)
    }

    override fun actionPerformed(event: AnActionEvent) {
        val project = event.project ?: return
        val file = fileOf(event) ?: return
        val popup = popup(project, file)
        val button = event.inputEvent?.component
        if (shownFor != null && button != null) popup.showUnderneathOf(button) else popup.showInBestPositionFor(event.dataContext)
    }

    private fun popup(project: Project, file: VirtualFile): JBPopup {
        val items = engineItems(EngineChoice.chosen(project, file, textOf(file)))
        return JBPopupFactory.getInstance().createPopupChooserBuilder(items)
            .setTitle(TITLE)
            .setAdText(engineHint(file.name))
            .setRenderer(EngineRenderer())
            .setNamerForFiltering { it.engine }
            .setSelectedValue(items.first { it.current }, true)
            .setItemChosenCallback { choose(project, file, it.engine) }
            .createPopup()
    }

    /** The user picked [engine]: remember it, or forget the old pick when this is the file's own engine. */
    fun choose(project: Project, file: VirtualFile, engine: String) {
        EngineChoice.pick(project, file, textOf(file), engine)
        val split = FileEditorManager.getInstance(project).getSelectedEditor(file) as? TextEditorWithPreview ?: return
        val layout = layoutAfterPick(split.getLayout())
        if (layout != null && layout != split.getLayout()) split.setLayout(layout)
    }

    companion object {
        const val TITLE = "Select Layout Engine"
        const val CURRENT = "current"
    }
}
