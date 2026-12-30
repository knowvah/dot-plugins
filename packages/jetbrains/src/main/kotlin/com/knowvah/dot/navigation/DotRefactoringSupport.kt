// SPDX-License-Identifier: MIT
package com.knowvah.dot.navigation

import com.intellij.codeInsight.TargetElementEvaluatorEx
import com.intellij.codeInsight.TargetElementEvaluatorEx2
import com.intellij.lang.refactoring.RefactoringSupportProvider
import com.intellij.openapi.editor.Editor
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiFile
import com.intellij.psi.PsiReference
import com.knowvah.dot.lang.DotFile
import com.knowvah.dot.psi.DotNodeId

/** The last ASCII code unit. Above it, every code unit is a letter of a DOT name. */
private const val LAST_ASCII = 0x7F

/** A numeral may end in it. */
private const val DECIMAL_POINT = '.'

/**
 * A node is renamed where it is written in the editor. When the typing is done the IDE takes it back and runs
 * the rename itself, so the new name gets the quotes it needs in every place.
 */
class DotRefactoringSupport : RefactoringSupportProvider() {
    override fun isMemberInplaceRenameAvailable(element: PsiElement, context: PsiElement?): Boolean = element is DotNodeId
}

/**
 * Which node the IDE takes a cursor to be on, for find usages and rename: the rule of [declarationAt], and no
 * other. Without it the IDE would take any node id under the cursor for a declaration, an HTML name too.
 */
class DotTargetElementEvaluator : TargetElementEvaluatorEx2(), TargetElementEvaluatorEx {
    /** A name may end in a character no Java name has; the IDE asks so that a cursor right after it is on it. */
    override fun isIdentifierPart(element: PsiFile, text: CharSequence, offset: Int): Boolean =
        text[offset] == DECIMAL_POINT || text[offset].code > LAST_ASCII

    /** A node id is a declaration only where [adjustReferenceOrReferencedElement] says so. */
    override fun isAcceptableNamedParent(parent: PsiElement): Boolean = parent !is DotNodeId

    override fun adjustReferenceOrReferencedElement(file: PsiFile, editor: Editor, offset: Int, flags: Int, refElement: PsiElement?): PsiElement? =
        if (file is DotFile) declarationAt(file, offset) else refElement

    override fun getElementByReference(ref: PsiReference, flags: Int): PsiElement? = null
}
