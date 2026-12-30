// SPDX-License-Identifier: MIT
package com.knowvah.dot.navigation

import com.intellij.lang.findUsages.FindUsagesProvider
import com.intellij.openapi.application.QueryExecutorBase
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiReference
import com.intellij.psi.search.PsiSearchScopeUtil
import com.intellij.psi.search.searches.ReferencesSearch
import com.intellij.util.Processor
import com.knowvah.dot.psi.DotNodeId

/** What the usages of a node are called. */
private const val NODE_TYPE = "node"

/** Find usages for a node of a DOT file. The words of the file need no scanner of ours: [DotNodeReferenceSearch] finds the uses. */
class DotFindUsagesProvider : FindUsagesProvider {
    override fun canFindUsagesFor(psiElement: PsiElement): Boolean = psiElement is DotNodeId && !psiElement.isHtml

    override fun getHelpId(psiElement: PsiElement): String? = null

    override fun getType(element: PsiElement): String = NODE_TYPE

    override fun getDescriptiveName(element: PsiElement): String = (element as? DotNodeId)?.name.orEmpty()

    override fun getNodeText(element: PsiElement, useFullName: Boolean): String = getDescriptiveName(element)
}

/**
 * Finds the references to a node by its name and not by its text: `"a" + "b"` is a use of `ab`, and
 * `"say \"hi\""` of `say "hi"`, which a search for the words of the name in the text would miss.
 */
class DotNodeReferenceSearch : QueryExecutorBase<PsiReference, ReferencesSearch.SearchParameters>(true) {
    override fun processQuery(parameters: ReferencesSearch.SearchParameters, consumer: Processor<in PsiReference>) {
        val declaration = parameters.elementToSearch as? DotNodeId ?: return
        val scope = parameters.effectiveSearchScope
        val references = usesOf(declaration)
            .filter { PsiSearchScopeUtil.isInScope(scope, it) }
            .mapNotNull { it.reference }
            .filter { it.isReferenceTo(declaration) }
        // The one who asks says when it has enough.
        for (reference in references) if (!consumer.process(reference)) return
    }
}
