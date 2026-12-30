// SPDX-License-Identifier: MIT
package com.knowvah.dot.psi

import com.intellij.extapi.psi.ASTWrapperPsiElement
import com.intellij.lang.ASTNode
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiNameIdentifierOwner
import com.intellij.psi.PsiReference
import com.intellij.psi.search.LocalSearchScope
import com.intellij.psi.search.SearchScope
import com.intellij.psi.util.PsiTreeUtil
import com.knowvah.dot.lang.model.DotIds
import com.knowvah.dot.navigation.DotElementFactory
import com.knowvah.dot.navigation.DotNodeReference

/**
 * `id (: id (: id)?)?`: a node where a statement names it, with an optional port and compass point.
 *
 * Its name is the text of its id, so `a` and `"a"` are one node. The first place a node is written in a file is
 * its declaration; every later place has a reference to it. A node whose name is an HTML string is left alone:
 * it has no reference and is the target of none.
 */
class DotNodeId(node: ASTNode) : ASTWrapperPsiElement(node), PsiNameIdentifierOwner {
    /** The id that names the node, without the port and the compass point. A node id starts with it. */
    override fun getNameIdentifier(): DotId = checkNotNull(PsiTreeUtil.getChildOfType(this, DotId::class.java))

    /** True when the name is one HTML string, which is another node than the same text in quotes. */
    val isHtml: Boolean get() = DotIds.isHtmlId(nameIdentifier.text)

    override fun getName(): String = DotIds.idText(nameIdentifier.text)

    /** Writes [name] over the id, with quotes when it needs them. The port and the compass point stay. */
    override fun setName(name: String): PsiElement {
        nameIdentifier.replace(DotElementFactory.id(project, name))
        return this
    }

    override fun getTextOffset(): Int = nameIdentifier.textOffset

    override fun getReference(): PsiReference? = DotNodeReference.of(this)

    /** A node is known in its file and nowhere else. */
    override fun getUseScope(): SearchScope = LocalSearchScope(containingFile)
}
