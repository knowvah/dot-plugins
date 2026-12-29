// SPDX-License-Identifier: MIT
package com.knowvah.dot.explorer

import com.intellij.openapi.components.Service
import com.intellij.openapi.components.service
import com.intellij.openapi.fileEditor.FileEditorManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile

/** The project's explorer tabs: `open` of `packages/vscode/src/explorer-commands.ts`. */
@Service(Service.Level.PROJECT)
class ExplorerService(private val project: Project) {
    /** Shows the file's explorer tab: a new one, or the one it has. From now on the explorer is not offered for it. */
    fun open(file: VirtualFile) {
        ExplorerOffers.getInstance().opened(file.url)
        FileEditorManager.getInstance(project).openFile(ExplorerVirtualFile(file), true)
    }

    /** The file's explorer, if its tab is open. */
    fun editorFor(file: VirtualFile): ExplorerEditor? =
        FileEditorManager.getInstance(project).getEditors(ExplorerVirtualFile(file)).firstNotNullOfOrNull { it as? ExplorerEditor }

    /**
     * Whether the last change of engine left the file's open explorer as it was, because the file has positions of
     * its own. False if the file is not open in the explorer.
     */
    fun keptOwnPositions(file: VirtualFile): Boolean = editorFor(file)?.keptOwnPositions == true

    companion object {
        fun getInstance(project: Project): ExplorerService = project.service()
    }
}
