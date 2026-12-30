// SPDX-License-Identifier: MIT
package com.knowvah.dot.inspections

import com.intellij.modcommand.ModPsiUpdater
import com.intellij.modcommand.PsiUpdateModCommandQuickFix
import com.intellij.openapi.project.Project
import com.intellij.psi.PsiElement

/**
 * Writes [text] over the piece of the tree its problem is on. The platform runs it on a copy of the file and
 * makes the change from that, so the same fix gives the preview, changes the file, and fixes all in one go.
 */
class DotReplaceTextFix(private val title: String, private val text: String) : PsiUpdateModCommandQuickFix() {
    override fun getName(): String = title

    /** What the fixes of one kind are called together, where the IDE offers all of them at once. */
    override fun getFamilyName(): String = "Change to the suggested text"

    override fun applyFix(project: Project, element: PsiElement, updater: ModPsiUpdater) {
        val range = element.textRange
        element.containingFile.fileDocument.replaceString(range.startOffset, range.endOffset, text)
    }
}
