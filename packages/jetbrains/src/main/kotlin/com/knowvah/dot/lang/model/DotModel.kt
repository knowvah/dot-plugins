// SPDX-License-Identifier: MIT
/**
 * What the features ask about a DOT file: the kind of graph, every attribute with the place it is written in,
 * every occurrence of a node, and the edge operators. Read from the tree of the tolerant parser, so a file with
 * syntax errors still gives everything that parsed.
 *
 * It mirrors `packages/language/src/model.ts`: the same shapes, the same rules, and the cases of its test. What
 * it gives is plain data, so the checks and the completion that use it need no tree.
 */
package com.knowvah.dot.lang.model

import com.intellij.lang.ASTNode
import com.intellij.psi.PsiFile
import com.intellij.psi.tree.IElementType
import com.intellij.psi.util.CachedValueProvider
import com.intellij.psi.util.CachedValuesManager
import com.knowvah.dot.lang.DotElementTypes
import com.knowvah.dot.lang.DotTokenKind
import com.knowvah.dot.lang.DotTokenTypes

private const val CLUSTER_ATTRIBUTE = "cluster"

enum class GraphKind(val keyword: String) { GRAPH("graph"), DIGRAPH("digraph") }

/** One `name=value`, in a body or in a list. */
data class AttributeSite(
    /** The text of the name: `"color"` is `color`. */
    val name: String,
    val nameStart: Int,
    val nameEnd: Int,
    /** The text of the value; null for an HTML string and for a missing value. */
    val value: String?,
    /** The range of the value; null when the value is missing. */
    val valueStart: Int?,
    val valueEnd: Int?,
    val place: DotPlace,
)

/** A node id where it is written. The range is the id only, never its port. */
data class NodeOccurrence(
    /** The text of the id: `a` and `"a"` are the same node. */
    val name: String,
    val start: Int,
    val end: Int,
    /** True for an HTML string, which is another node than the same text in quotes. */
    val html: Boolean,
)

/** `->` or `--`, where it is written. */
data class EdgeOperator(val op: String, val start: Int, val end: Int)

private val ASTNode.end: Int get() = startOffset + textLength

private fun ASTNode.childNodes(type: IElementType): List<ASTNode> = getChildren(null).filter { it.elementType == type }

private fun ASTNode.kind(): DotTokenKind? = DotTokenTypes.kindOf(elementType)

private class ModelBuilder {
    val sites = mutableListOf<AttributeSite>()
    val nodes = mutableListOf<NodeOccurrence>()
    val edgeOps = mutableListOf<EdgeOperator>()
    val clusters = mutableSetOf<ASTNode>()

    /** The statements of a body. [place] is where an attribute written in the body itself belongs. */
    fun body(body: ASTNode, place: DotPlace) {
        for (statement in body.getChildren(null)) statement(statement, place)
    }

    private fun statement(statement: ASTNode, place: DotPlace) {
        when (statement.elementType) {
            DotElementTypes.ATTRIBUTE -> sites += site(statement, place)
            DotElementTypes.ATTRIBUTE_STATEMENT -> lists(statement, targetOf(statement, place))
            DotElementTypes.NODE_STATEMENT -> nodesOrEdges(statement, DotPlace.NODE)
            DotElementTypes.EDGE_STATEMENT -> nodesOrEdges(statement, DotPlace.EDGE)
            // A list after a subgraph on its own applies to nothing, so it gives no sites.
            DotElementTypes.SUBGRAPH_STATEMENT -> operands(statement)
        }
    }

    private fun nodesOrEdges(statement: ASTNode, place: DotPlace) {
        operands(statement)
        lists(statement, place)
    }

    /** `graph [...]` belongs to the body it is in; `node [...]` and `edge [...]` to nodes and edges. */
    private fun targetOf(statement: ASTNode, place: DotPlace): DotPlace = when (statement.firstChildNode.kind()) {
        DotTokenKind.NODE -> DotPlace.NODE
        DotTokenKind.EDGE -> DotPlace.EDGE
        else -> place
    }

    private fun lists(statement: ASTNode, place: DotPlace) {
        for (list in statement.childNodes(DotElementTypes.ATTRIBUTE_LIST)) {
            for (attribute in list.childNodes(DotElementTypes.ATTRIBUTE)) sites += site(attribute, place)
        }
    }

    private fun site(attribute: ASTNode, place: DotPlace): AttributeSite {
        val ids = attribute.childNodes(DotElementTypes.ID)
        val name = ids.first()
        val value = ids.getOrNull(1)
        val valueSource = value?.text
        return AttributeSite(
            name = DotIds.idText(name.text),
            nameStart = name.startOffset,
            nameEnd = name.end,
            value = valueSource?.takeUnless(DotIds::isHtmlId)?.let(DotIds::idText),
            valueStart = value?.startOffset,
            valueEnd = value?.end,
            place = place,
        )
    }

    /** The node ids, subgraphs and edge operators of a statement, in the order of the text. */
    private fun operands(statement: ASTNode) {
        for (child in statement.getChildren(null)) {
            when (child.elementType) {
                DotElementTypes.NODE_ID -> node(child)
                DotElementTypes.SUBGRAPH -> subgraph(child)
                else -> edgeOperator(child)
            }
        }
    }

    private fun edgeOperator(token: ASTNode) {
        val kind = token.kind()
        if (kind != DotTokenKind.DIRECTED_EDGE && kind != DotTokenKind.UNDIRECTED_EDGE) return
        edgeOps += EdgeOperator(token.text, token.startOffset, token.end)
    }

    private fun node(nodeId: ASTNode) {
        val id = nodeId.childNodes(DotElementTypes.ID).first()
        val source = id.text
        nodes += NodeOccurrence(DotIds.idText(source), id.startOffset, id.end, DotIds.isHtmlId(source))
    }

    /**
     * A subgraph is a cluster when its name starts with `cluster`, in any letter case, or when it sets
     * `cluster` to true, as in Graphviz. The attributes of its body get their place once the body is read.
     */
    private fun subgraph(subgraph: ASTNode) {
        val name = subgraph.childNodes(DotElementTypes.ID).firstOrNull()
        val named = name != null && isClusterName(DotIds.idText(name.text))
        val own = subgraph.childNodes(DotElementTypes.BODY).firstOrNull()?.let(::ownSites).orEmpty()
        if (!named && !setsCluster(own)) return
        clusters += subgraph
        for (index in own) sites[index] = sites[index].copy(place = DotPlace.CLUSTER)
    }

    /** Reads the statements of a subgraph's body; returns the indexes of the sites that belong to the body itself. */
    private fun ownSites(body: ASTNode): List<Int> {
        val own = mutableListOf<Int>()
        for (statement in body.getChildren(null)) {
            val before = sites.size
            statement(statement, DotPlace.SUBGRAPH)
            if (isOfBody(statement)) own += before until sites.size
        }
        return own
    }

    /** True for a statement whose attributes belong to the body it is in: `a=b` and `graph [...]`. */
    private fun isOfBody(statement: ASTNode): Boolean {
        if (statement.elementType == DotElementTypes.ATTRIBUTE) return true
        return statement.elementType == DotElementTypes.ATTRIBUTE_STATEMENT && targetOf(statement, DotPlace.SUBGRAPH) == DotPlace.SUBGRAPH
    }

    /** True when the last `cluster` attribute among the sites at [indexes] is true. */
    private fun setsCluster(indexes: List<Int>): Boolean =
        isTrueValue(indexes.map { sites[it] }.lastOrNull { it.name == CLUSTER_ATTRIBUTE }?.value)
}

/** What one DOT file holds. Made by [DotModel.of]; never changed after. */
class DotModel(
    val text: String,
    /** Null when the text has no `graph` or `digraph` keyword. */
    val kind: GraphKind?,
    val strict: Boolean,
    /** In the order of the text. */
    val sites: List<AttributeSite>,
    val nodes: List<NodeOccurrence>,
    val edgeOps: List<EdgeOperator>,
    /** The `subgraph` nodes of the tree that are clusters. */
    val clusters: Set<ASTNode>,
) {
    companion object {
        /** The model of [file], kept with the file until the file changes. */
        fun of(file: PsiFile): DotModel = CachedValuesManager.getCachedValue(file) {
            CachedValueProvider.Result.create(read(file.node, file.text), file)
        }

        /** Reads the model from the tree of a DOT file. Never fails, whatever the text. */
        fun read(root: ASTNode, text: String): DotModel {
            val graph = root.childNodes(DotElementTypes.GRAPH).firstOrNull()
            val builder = ModelBuilder()
            graph?.childNodes(DotElementTypes.BODY)?.firstOrNull()?.let { builder.body(it, DotPlace.GRAPH) }
            // The kind keyword of the graph, and whether `strict` stands before it.
            val keywords = graph?.getChildren(null).orEmpty().mapNotNull { it.kind() }
            val kind = keywords.firstNotNullOfOrNull { keyword -> GraphKind.entries.find { it.keyword == keyword.typeName } }
            return DotModel(text, kind, DotTokenKind.STRICT in keywords, builder.sites, builder.nodes, builder.edgeOps, builder.clusters)
        }
    }
}
