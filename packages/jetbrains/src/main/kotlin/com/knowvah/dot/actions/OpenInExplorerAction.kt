// SPDX-License-Identifier: MIT
package com.knowvah.dot.actions

import com.intellij.openapi.actionSystem.ActionUpdateThread
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.actionSystem.PlatformCoreDataKeys
import com.intellij.openapi.actionSystem.ex.ActionUtil
import com.intellij.openapi.project.DumbAwareAction
import com.intellij.openapi.vfs.VirtualFile
import com.knowvah.dot.explorer.ExplorerService
import com.knowvah.dot.explorer.ExplorerVirtualFile
import com.knowvah.dot.explorer.OPEN_IN_EXPLORER
import com.knowvah.dot.lang.DotFiles

/** The file an action is about: the one its button was made for, else the selected editor's, else the selected file. */
internal fun shownFile(event: AnActionEvent, shownFor: VirtualFile?): VirtualFile? =
    shownFor ?: event.getData(PlatformCoreDataKeys.FILE_EDITOR)?.file ?: event.getData(CommonDataKeys.VIRTUAL_FILE)

/** A DOT file on its own. Not an explorer tab's file, whose name also ends in `.dot` or `.gv`. */
internal fun VirtualFile.isDotSource(): Boolean = isValid && this !is ExplorerVirtualFile && DotFiles.isDot(this)

/**
 * Open in Explorer: shows a DOT file in the large-graph explorer, as `dot.openInExplorer` of the VS Code extension.
 *
 * Registered in `plugin.xml` with no file: it then works on the DOT file of the selected editor, or the one
 * selected in the Project view. Made for one file ([shownFor]) it is that file's toolbar button.
 */
class OpenInExplorerAction(private val shownFor: VirtualFile? = null) : DumbAwareAction(OPEN_IN_EXPLORER) {
    override fun getActionUpdateThread(): ActionUpdateThread = ActionUpdateThread.BGT

    private fun fileOf(event: AnActionEvent): VirtualFile? = shownFile(event, shownFor)?.takeIf { it.isDotSource() }

    override fun update(event: AnActionEvent) {
        event.presentation.isEnabledAndVisible = event.project != null && fileOf(event) != null
        event.presentation.putClientProperty(ActionUtil.SHOW_TEXT_IN_TOOLBAR, true)
    }

    override fun actionPerformed(event: AnActionEvent) {
        val project = event.project ?: return
        val file = fileOf(event) ?: return
        ExplorerService.getInstance(project).open(file)
    }
}
