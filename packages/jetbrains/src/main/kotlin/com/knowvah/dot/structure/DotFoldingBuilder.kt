// SPDX-License-Identifier: MIT
package com.knowvah.dot.structure

import com.intellij.lang.ASTNode
import com.intellij.lang.folding.FoldingBuilderEx
import com.intellij.lang.folding.FoldingDescriptor
import com.intellij.openapi.editor.Document
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.util.TextRange
import com.intellij.psi.PsiElement

/**
 * Folding in a DOT file: what `folds` in `DotOutline.kt` gives, shown as `{...}`, `[...]` and `/*...*/`. Nothing
 * is folded when a file opens. The rule reads tokens only, so it also works while indexes are built.
 */
class DotFoldingBuilder : FoldingBuilderEx(), DumbAware {
    override fun buildFoldRegions(root: PsiElement, document: Document, quick: Boolean): Array<FoldingDescriptor> {
        val node = root.node
        val base = node.startOffset
        return folds(node.chars).map { fold ->
            val range = TextRange(base + fold.start, base + fold.end)
            FoldingDescriptor(holderOf(node, range), range, null, fold.kind.placeholder)
        }.toTypedArray()
    }

    /** The smallest piece of the tree under [root] that holds [range]: a region must lie inside its piece. */
    private fun holderOf(root: ASTNode, range: TextRange): ASTNode {
        val leaf = root.findLeafElementAt(range.startOffset - root.startOffset) ?: return root
        return generateSequence(leaf) { it.treeParent }.firstOrNull { it.textRange.contains(range) } ?: root
    }

    /** Every region carries its own placeholder; this one is for a region without. */
    override fun getPlaceholderText(node: ASTNode): String = "..."

    override fun isCollapsedByDefault(node: ASTNode): Boolean = false
}
