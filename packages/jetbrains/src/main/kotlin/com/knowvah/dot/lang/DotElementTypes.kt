// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.lang.ASTNode
import com.intellij.psi.PsiElement
import com.intellij.psi.tree.IElementType
import com.intellij.psi.tree.IFileElementType
import com.knowvah.dot.psi.DotAttribute
import com.knowvah.dot.psi.DotAttributeList
import com.knowvah.dot.psi.DotAttributeStatement
import com.knowvah.dot.psi.DotBody
import com.knowvah.dot.psi.DotEdgeStatement
import com.knowvah.dot.psi.DotGraph
import com.knowvah.dot.psi.DotId
import com.knowvah.dot.psi.DotNodeId
import com.knowvah.dot.psi.DotNodeStatement
import com.knowvah.dot.psi.DotSubgraph
import com.knowvah.dot.psi.DotSubgraphStatement
import com.knowvah.dot.psi.DotTrailing

/** The type of a node of the tree, or of a token only the parser's lexer gives. */
class DotElementType(name: String) : IElementType(name, DotLanguage)

/**
 * The kinds of node in the tree of a DOT file. They are the `NODE_KINDS` of `packages/language/src/tree.ts`, under
 * the same names, so that what reads the tree here reads it as the TypeScript does. Two kinds are the platform's:
 * the file, and the error (`TokenType.ERROR_ELEMENT`), which a marker's `error` makes.
 */
object DotElementTypes {
    /** The whole text: white space, at most one graph, and what follows it. */
    val FILE = IFileElementType(DotLanguage)

    /** `strict? (graph | digraph) id? body`. */
    val GRAPH = DotElementType("graph")

    /** `{ statements }`, of a graph or a subgraph. */
    val BODY = DotElementType("body")

    /** `(subgraph id?)? body`. */
    val SUBGRAPH = DotElementType("subgraph")

    /** `(graph | node | edge) [...]`. */
    val ATTRIBUTE_STATEMENT = DotElementType("attributeStatement")

    /** `name = value`, in a body or in a list. */
    val ATTRIBUTE = DotElementType("attribute")

    /** One or more node ids, with optional lists. */
    val NODE_STATEMENT = DotElementType("nodeStatement")

    /** Node ids and subgraphs joined by edge operators, with optional lists. */
    val EDGE_STATEMENT = DotElementType("edgeStatement")

    /** A subgraph on its own, with optional lists. */
    val SUBGRAPH_STATEMENT = DotElementType("subgraphStatement")

    /** `[ attributes ]`. */
    val ATTRIBUTE_LIST = DotElementType("attributeList")

    /** `id (: id (: id)?)?`: a node with an optional port and compass point. */
    val NODE_ID = DotElementType("nodeId")

    /** One identifier, numeral or string, or strings joined by `+`. */
    val ID = DotElementType("id")

    /** What follows the graph's closing brace. Graphviz does not read it, and neither does the parser. */
    val TRAILING = DotElementType("trailing")

    /**
     * A block comment that runs to the end of the text and is never closed. It is a token and no comment, so that the
     * parser sees it and reports it where it stands, as the TypeScript parser does. Only [DotParsingLexer] gives it.
     */
    val UNCLOSED_COMMENT = DotElementType("unclosedComment")

    private val ELEMENTS: Map<IElementType, (ASTNode) -> PsiElement> = mapOf(
        GRAPH to ::DotGraph,
        BODY to ::DotBody,
        SUBGRAPH to ::DotSubgraph,
        ATTRIBUTE_STATEMENT to ::DotAttributeStatement,
        ATTRIBUTE to ::DotAttribute,
        NODE_STATEMENT to ::DotNodeStatement,
        EDGE_STATEMENT to ::DotEdgeStatement,
        SUBGRAPH_STATEMENT to ::DotSubgraphStatement,
        ATTRIBUTE_LIST to ::DotAttributeList,
        NODE_ID to ::DotNodeId,
        ID to ::DotId,
        TRAILING to ::DotTrailing,
    )

    /** The element of a node the parser made. The platform asks for these kinds only. */
    fun createElement(node: ASTNode): PsiElement = ELEMENTS.getValue(node.elementType)(node)
}
