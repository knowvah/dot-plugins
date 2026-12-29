// SPDX-License-Identifier: MIT
/**
 * The warning on a file's `engine:` line when a remembered engine overrides it. As `refreshDiagnostics` in
 * `packages/vscode/src/preview-manager.ts`.
 */
package com.knowvah.dot.diagnostics

import com.intellij.codeInsight.daemon.DaemonCodeAnalyzer
import com.intellij.lang.annotation.AnnotationHolder
import com.intellij.lang.annotation.Annotator
import com.intellij.lang.annotation.HighlightSeverity
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.util.TextRange
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiFile
import com.intellij.psi.PsiManager
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.engine.EngineChoiceListener
import com.knowvah.dot.engine.EngineDirective
import com.knowvah.dot.engine.engineConflict
import com.knowvah.dot.lang.DotFiles

/** VS Code's words, with the IDE's names for the action and the fix. */
fun conflictMessage(declared: String, override: String): String =
    "This file declares engine \"$declared\", but a remembered selection \"$override\" is overriding it in the preview. " +
        "Pick \"$declared\" with Select Layout Engine, or use the quick fix, to clear the override."

/** Where the directive is in the text: its line and columns as offsets. Lines end at `\n`, as in a document. */
fun conflictRange(text: CharSequence, directive: EngineDirective): TextRange {
    var lineStart = 0
    repeat(directive.line) { lineStart = text.indexOf('\n', lineStart) + 1 }
    return TextRange(lineStart + directive.start, lineStart + directive.end)
}

/**
 * Registered for the TextMate language in `dot-textmate.xml`, which names this class. That language has every file
 * a TextMate grammar colours, so anything that is not a DOT file is left alone. One look for each file.
 *
 * `DumbAware`, because it reads no index. Without the mark the IDE does not call an annotator while it indexes,
 * nor ever for a file it does not index, such as one opened from outside the project.
 */
class EngineConflictAnnotator : Annotator, DumbAware {
    override fun annotate(element: PsiElement, holder: AnnotationHolder) {
        if (element !is PsiFile) return
        val file = element.originalFile.virtualFile?.takeIf(DotFiles::isDot) ?: return
        val text = element.viewProvider.contents
        val conflict = engineConflict(text, EngineChoice.remembered(element.project, file)) ?: return
        holder.newAnnotation(HighlightSeverity.WARNING, conflictMessage(conflict.directive.engine, conflict.override))
            .range(conflictRange(text, conflict.directive))
            .withFix(ClearEngineOverrideFix(file))
            .create()
    }
}

/**
 * Has a file looked at again after its engine was picked or cleared, so the warning comes and goes at once and
 * not at the next keystroke. Registered as a project listener in `dot-textmate.xml`, which names this class.
 */
class EngineConflictRefresher(private val project: Project) : EngineChoiceListener {
    override fun engineChanged(file: VirtualFile) {
        if (project.isDisposed || !file.isValid) return
        val psiFile = PsiManager.getInstance(project).findFile(file) ?: return
        DaemonCodeAnalyzer.getInstance(project).restart(psiFile, "DOT engine changed")
    }
}
