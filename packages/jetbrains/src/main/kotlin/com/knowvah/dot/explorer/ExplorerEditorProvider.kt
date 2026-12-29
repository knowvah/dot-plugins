// SPDX-License-Identifier: MIT
package com.knowvah.dot.explorer

import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorPolicy
import com.intellij.openapi.fileEditor.FileEditorProvider
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile

/**
 * Opens an [ExplorerVirtualFile] as an explorer tab, and nothing else.
 *
 * `plugin.xml` names this class, so its fully qualified name is a contract.
 */
class ExplorerEditorProvider : FileEditorProvider, DumbAware {
    override fun accept(project: Project, file: VirtualFile): Boolean = file is ExplorerVirtualFile

    override fun createEditor(project: Project, file: VirtualFile): FileEditor = ExplorerEditor(project, file as ExplorerVirtualFile)

    override fun getEditorTypeId(): String = EDITOR_TYPE_ID

    override fun getPolicy(): FileEditorPolicy = FileEditorPolicy.HIDE_DEFAULT_EDITOR

    companion object {
        const val EDITOR_TYPE_ID = "dot-explorer"
    }
}
