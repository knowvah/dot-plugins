// SPDX-License-Identifier: MIT
package com.knowvah.dot.inspections

import com.intellij.codeInspection.LocalInspectionTool
import com.intellij.codeInspection.ProblemsHolder
import com.intellij.openapi.project.DumbAware
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiElementVisitor
import com.intellij.psi.PsiFile
import com.intellij.psi.util.PsiTreeUtil
import com.knowvah.dot.lang.DotFile
import com.knowvah.dot.lang.model.DotMessages
import com.knowvah.dot.lang.model.DotModel

/** The id in the shared messages of the title of a fix that replaces a text. */
private const val REPLACE_TITLE = "fix.replace"

/** A fix that writes [text] over the range of its finding. Data, as `Fix` in `diagnostics.ts`. */
data class DotTextFix(val title: String, val text: String)

/** The fix that changes the text of a finding to [text], with the title both editors show. */
fun replacement(text: String): DotTextFix = DotTextFix(DotMessages.message(REPLACE_TITLE, text), text)

/** One problem a check found: where, what to say, and a fix when there is one. Data, as `Diagnostic` there. */
data class DotFinding(val start: Int, val end: Int, val message: String, val fix: DotTextFix? = null)

/**
 * What the DOT inspections share. A check is a plain function from the model of a file to findings; this class
 * shows each finding on the piece of the tree it covers. Its level and whether it runs come from the profile:
 * `plugin.xml` gives the defaults.
 *
 * `DumbAware`, because the model reads the file's own tree and no index. Without the mark the IDE runs no
 * inspection while it indexes, which takes minutes in a large project and all of a short run on a CI machine.
 * The fix of a finding is offered once the indexing has ended: the platform wraps a mod-command fix in an action
 * of its own that is not `DumbAware` and does not ask the fix (`QuickFixWrapper.ModCommandQuickFixAction`, the
 * same in 2026.2 and 2026.3), so a mark on `DotReplaceTextFix` would change nothing.
 */
abstract class DotInspection : LocalInspectionTool(), DumbAware {
    /** The findings of this check in a file. */
    protected abstract fun findings(model: DotModel): List<DotFinding>

    override fun buildVisitor(holder: ProblemsHolder, isOnTheFly: Boolean): PsiElementVisitor = object : PsiElementVisitor() {
        override fun visitFile(file: PsiFile) {
            if (file !is DotFile) return
            for (finding in findings(DotModel.of(file))) register(holder, file, finding)
        }
    }

    private fun register(holder: ProblemsHolder, file: PsiFile, finding: DotFinding) {
        // A finding covers a token or an id, which the model read from this very tree.
        val element = checkNotNull(PsiTreeUtil.findElementOfClassAtRange(file, finding.start, finding.end, PsiElement::class.java)) {
            "No element from ${finding.start} to ${finding.end}"
        }
        val fixes = listOfNotNull(finding.fix?.let { DotReplaceTextFix(it.title, it.text) })
        holder.registerProblem(element, finding.message, *fixes.toTypedArray())
    }
}
