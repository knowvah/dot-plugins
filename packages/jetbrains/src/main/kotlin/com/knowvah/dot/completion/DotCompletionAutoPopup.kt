// SPDX-License-Identifier: MIT
package com.knowvah.dot.completion

import com.intellij.codeInsight.AutoPopupController
import com.intellij.codeInsight.editorActions.TypedHandlerDelegate
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.project.Project
import com.intellij.psi.PsiFile
import com.knowvah.dot.lang.DotFile

/**
 * Opens the completion list in a DOT file after `=`, `[`, `,`, `:`, `>` and `-`, as the VS Code extension does;
 * after a letter the platform opens it by itself. The list is asked for once the typed character is in the file,
 * and nothing is shown where nothing fits.
 */
class DotCompletionAutoPopup : TypedHandlerDelegate() {
    override fun checkAutoPopup(charTyped: Char, project: Project, editor: Editor, file: PsiFile): Result {
        if (file is DotFile && charTyped in AUTO_POPUP_CHARACTERS) AutoPopupController.getInstance(project).scheduleAutoPopup(editor)
        return Result.CONTINUE
    }
}
