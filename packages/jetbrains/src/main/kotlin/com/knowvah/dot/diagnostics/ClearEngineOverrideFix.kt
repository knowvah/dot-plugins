// SPDX-License-Identifier: MIT
package com.knowvah.dot.diagnostics

import com.intellij.codeInsight.intention.IntentionAction
import com.intellij.codeInsight.intention.preview.IntentionPreviewInfo
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.psi.PsiFile
import com.knowvah.dot.engine.EngineChoice

/**
 * The quick fix on the conflict warning: forgets the engine remembered for the file, so its own `engine:` line
 * counts again. As `dot.clearEngineOverride` in `packages/vscode/src/extension.ts`. It changes no text.
 *
 * `DumbAware` for the same reason as the annotator that offers it: it reads no index.
 */
class ClearEngineOverrideFix(private val file: VirtualFile) : IntentionAction, DumbAware {
    override fun getText(): String = NAME

    override fun getFamilyName(): String = NAME

    override fun isAvailable(project: Project, editor: Editor?, psiFile: PsiFile?): Boolean =
        file.isValid && EngineChoice.remembered(project, file) != null

    override fun invoke(project: Project, editor: Editor?, psiFile: PsiFile?) = EngineChoice.clear(project, file)

    /** Nothing in the document changes, so no write action. */
    override fun startInWriteAction(): Boolean = false

    /** There is no change of text to show. Without this the IDE would run the fix on a copy of the file to find one. */
    override fun generatePreview(project: Project, editor: Editor, psiFile: PsiFile): IntentionPreviewInfo = IntentionPreviewInfo.EMPTY

    companion object {
        const val NAME = "Clear remembered engine override"
    }
}
