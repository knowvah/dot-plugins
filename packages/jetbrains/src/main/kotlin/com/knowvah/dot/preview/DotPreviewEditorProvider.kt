// SPDX-License-Identifier: MIT
package com.knowvah.dot.preview

import com.intellij.openapi.actionSystem.ActionGroup
import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.DefaultActionGroup
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorPolicy
import com.intellij.openapi.fileEditor.FileEditorProvider
import com.intellij.openapi.fileEditor.TextEditor
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.TextEditorWithPreview.Layout
import com.intellij.openapi.fileEditor.impl.text.TextEditorProvider
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.knowvah.dot.actions.OpenInExplorerAction
import com.knowvah.dot.actions.SelectEngineAction
import com.knowvah.dot.explorer.LARGE_FILE_BYTES
import com.knowvah.dot.lang.DotFiles

/** A large file opens with the editor only, so that opening it does not start a render that may run a minute. */
fun initialLayout(byteLength: Long): Layout =
    if (byteLength >= LARGE_FILE_BYTES) Layout.SHOW_EDITOR else Layout.SHOW_EDITOR_AND_PREVIEW

/** What a DOT file's toolbar holds: the engine in use, which is also the button to change it, and the way to the explorer. */
fun splitToolbarActions(file: VirtualFile): List<AnAction> = listOf(SelectEngineAction(file), OpenInExplorerAction(file))

/** The split editor of one DOT file, with the file's own buttons at the start of its toolbar. */
private class DotSplitEditor(source: TextEditor, private val preview: DotPreviewEditor, layout: Layout) :
    TextEditorWithPreview(source, preview, DotPreviewEditor.NAME, layout) {
    // With something on the left the toolbar is always shown; an empty one gives way to a floating one.
    override fun createLeftToolbarActionGroup(): ActionGroup = DefaultActionGroup(splitToolbarActions(preview.file))
}

/**
 * Opens `.dot` and `.gv` files as source plus preview. The split editor's own toolbar switches between editor,
 * both and preview.
 *
 * `plugin.xml` names this class, so its fully qualified name is a contract.
 */
class DotPreviewEditorProvider : FileEditorProvider, DumbAware {
    /** A file the IDE can open as text: one with a document. By name, whichever plugin owns the file type. */
    override fun accept(project: Project, file: VirtualFile): Boolean =
        DotFiles.isDot(file) && TextEditorProvider.getInstance().accept(project, file)

    override fun createEditor(project: Project, file: VirtualFile): FileEditor {
        val textEditor = TextEditorProvider.getInstance().createEditor(project, file) as TextEditor
        val document = FileDocumentManager.getInstance().getDocument(file) ?: textEditor.editor.document
        return DotSplitEditor(textEditor, DotPreviewEditor(project, file, document), initialLayout(file.length))
    }

    override fun getEditorTypeId(): String = EDITOR_TYPE_ID

    /** This provider supplies the text editor itself, inside the split view. The default one would be a second tab. */
    override fun getPolicy(): FileEditorPolicy = FileEditorPolicy.HIDE_DEFAULT_EDITOR

    companion object {
        const val EDITOR_TYPE_ID = "dot-preview"
    }
}
