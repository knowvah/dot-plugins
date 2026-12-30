// SPDX-License-Identifier: MIT
/**
 * The uses of a node: `a` and `"a"` are one node, known in the whole file; a port is not part of the name; a name
 * that is an HTML string is left alone. The rules are plain functions over the model, the same as `nodes.ts` in
 * `packages/language/src`; the reference and the lookups below them put the rules on the tree.
 */
package com.knowvah.dot.navigation

import com.intellij.openapi.util.TextRange
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiFile
import com.intellij.psi.PsiReferenceBase
import com.intellij.psi.util.PsiTreeUtil
import com.knowvah.dot.lang.model.DotIds
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.NodeOccurrence
import com.knowvah.dot.psi.DotId
import com.knowvah.dot.psi.DotNodeId

/** A node and every place it is written, in the order of the text. The first is where "go to" leads. */
data class NodeOccurrences(val name: String, val ranges: List<TextRange>)

/** The occurrence the cursor is in. A cursor right before or right after a name is in it; of two that touch, the left. */
fun occurrenceAt(model: DotModel, offset: Int): NodeOccurrence? = model.nodes.firstOrNull { it.start <= offset && offset <= it.end }

/** Every place the node called [name] is written, in the order of the text. An HTML string is another node. */
fun occurrencesOf(model: DotModel, name: String): List<NodeOccurrence> = model.nodes.filter { !it.html && it.name == name }

/**
 * The node at [offset] and every place it is written, or null when the cursor is not on a node. A port, a
 * compass point, a keyword, an attribute's name or value and a subgraph's name are not nodes, and a node whose
 * name is an HTML string is left alone.
 */
fun occurrencesAt(model: DotModel, offset: Int): NodeOccurrences? {
    val at = occurrenceAt(model, offset)?.takeUnless { it.html } ?: return null
    return NodeOccurrences(at.name, occurrencesOf(model, at.name).map { TextRange(it.start, it.end) })
}

/**
 * True when [name] reads back as itself once it is written with the quotes it needs. A backslash right before a
 * quote or a line end, or at the end of the name, cannot be written in DOT.
 */
fun canBeWritten(name: String): Boolean = DotIds.idText(DotIds.quoteIfNeeded(name)) == name

/** The node id written at [occurrence] in [file]. */
private fun nodeIdAt(file: PsiFile, occurrence: NodeOccurrence): DotNodeId? =
    PsiTreeUtil.findElementOfClassAtRange(file, occurrence.start, occurrence.end, DotId::class.java)?.parent as? DotNodeId

/** The first place the node called [name] is written in [file]: its declaration. */
fun declarationOf(file: PsiFile, name: String): DotNodeId? =
    DotModel.of(file).nodes.firstOrNull { !it.html && it.name == name }?.let { nodeIdAt(file, it) }

/** The declaration of the node the cursor at [offset] is on, by the rule of [occurrencesAt]. */
fun declarationAt(file: PsiFile, offset: Int): DotNodeId? =
    occurrenceAt(DotModel.of(file), offset)?.takeUnless { it.html }?.let { declarationOf(file, it.name) }

/** Every node id in [file] that is the same node as [declaration], the declaration included, in the order of the text. */
fun usesOf(declaration: DotNodeId): List<DotNodeId> {
    val file = declaration.containingFile
    return occurrencesOf(DotModel.of(file), declaration.name).mapNotNull { nodeIdAt(file, it) }
}

/** From a later use of a node to the first place it is written. Its range is the name, never the port. */
class DotNodeReference private constructor(element: DotNodeId, range: TextRange) : PsiReferenceBase<DotNodeId>(element, range) {
    override fun resolve(): PsiElement? = declarationOf(element.containingFile, element.name)

    companion object {
        /** The reference of [nodeId]: none for the declaration itself, and none for an HTML name. */
        fun of(nodeId: DotNodeId): DotNodeReference? {
            if (nodeId.isHtml || declarationOf(nodeId.containingFile, nodeId.name) == nodeId) return null
            return DotNodeReference(nodeId, nodeId.nameIdentifier.textRangeInParent)
        }
    }
}
