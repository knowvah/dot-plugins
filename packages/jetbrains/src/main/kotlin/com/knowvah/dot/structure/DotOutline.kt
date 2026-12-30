// SPDX-License-Identifier: MIT
/**
 * What the structure view of a DOT file shows, and which of its lines fold. Plain functions that give data, the
 * same as `outline.ts` and `folding.ts` in `packages/language/src`; the shared structure cases hold the two
 * editors together.
 */
package com.knowvah.dot.structure

import com.intellij.lang.ASTNode
import com.knowvah.dot.lang.DotElementTypes
import com.knowvah.dot.lang.DotScanner
import com.knowvah.dot.lang.DotToken
import com.knowvah.dot.lang.DotTokenKind
import com.knowvah.dot.lang.DotTokenTypes
import com.knowvah.dot.lang.model.DotIds
import com.knowvah.dot.lang.model.DotModel

enum class OutlineKind(val id: String) { GRAPH("graph"), CLUSTER("cluster"), SUBGRAPH("subgraph"), NODE("node") }

/**
 * One entry of the outline: the graph, a cluster, a subgraph, or a node where it is first written.
 * [start] to [end] is its name as written, or the keyword or brace that stands for the name; [rangeStart] to
 * [rangeEnd] is the whole of it. A graph without a name has its keyword as [name]; a subgraph without one,
 * `subgraph`.
 */
data class OutlineEntry(
    val kind: OutlineKind,
    val name: String,
    val start: Int,
    val end: Int,
    val rangeStart: Int,
    val rangeEnd: Int,
    val children: List<OutlineEntry>,
)

/** The name of a subgraph that has none. */
private const val UNNAMED_SUBGRAPH = "subgraph"

private class Named(val name: String, val start: Int, val end: Int)

private val ASTNode.end: Int get() = startOffset + textLength

/** The first token of a node that has one, which every graph and subgraph does. */
private fun firstToken(node: ASTNode): ASTNode = generateSequence(node) { it.firstChildNode }.last()

private fun entry(kind: OutlineKind, named: Named, whole: ASTNode, children: List<OutlineEntry>) =
    OutlineEntry(kind, named.name, named.start, named.end, whole.startOffset, whole.end, children)

private class OutlineBuilder(private val model: DotModel) {
    /** The nodes listed so far. A node is listed once, where it is first written. */
    private val listed = mutableSetOf<Pair<Boolean, String>>()

    /** A graph is named by its id, else by its last keyword: `digraph`, `graph`, or `strict` when that is all. */
    fun graph(graph: ASTNode): OutlineEntry {
        val id = graph.findChildByType(DotElementTypes.ID)
        // A graph starts with a keyword. A comment between the keyword and the body is a token of the graph too.
        val keyword = graph.getChildren(DotTokenTypes.KEYWORDS).last()
        val named = id?.let(::named) ?: Named(checkNotNull(DotTokenTypes.kindOf(keyword.elementType)).typeName, keyword.startOffset, keyword.end)
        return entry(OutlineKind.GRAPH, named, graph, bodyOf(graph))
    }

    private fun named(id: ASTNode) = Named(DotIds.idText(id.text), id.startOffset, id.end)

    /** A subgraph without a name is named `subgraph`, at its keyword or, without one, at its brace. */
    private fun unnamed(subgraph: ASTNode): Named = firstToken(subgraph).let { Named(UNNAMED_SUBGRAPH, it.startOffset, it.end) }

    private fun bodyOf(owner: ASTNode): List<OutlineEntry> {
        val entries = mutableListOf<OutlineEntry>()
        val statements = owner.findChildByType(DotElementTypes.BODY)?.getChildren(null).orEmpty()
        for (child in statements.flatMap { it.getChildren(null).asList() }) {
            when (child.elementType) {
                DotElementTypes.SUBGRAPH -> entries += subgraph(child)
                DotElementTypes.NODE_ID -> node(child)?.let(entries::add)
            }
        }
        return entries
    }

    private fun subgraph(subgraph: ASTNode): OutlineEntry {
        val named = subgraph.findChildByType(DotElementTypes.ID)?.let(::named) ?: unnamed(subgraph)
        val kind = if (subgraph in model.clusters) OutlineKind.CLUSTER else OutlineKind.SUBGRAPH
        return entry(kind, named, subgraph, bodyOf(subgraph))
    }

    /** An HTML string is another node than the same text in quotes, so the two are listed apart. Null when listed. */
    private fun node(nodeId: ASTNode): OutlineEntry? {
        // A node id starts with its id.
        val id = checkNotNull(nodeId.findChildByType(DotElementTypes.ID))
        val named = named(id)
        if (!listed.add(DotIds.isHtmlId(id.text) to named.name)) return null
        return entry(OutlineKind.NODE, named, id, emptyList())
    }
}

/**
 * The outline of a file: one entry for the graph, or none when the text has no graph. [root] is the tree that
 * [model] was read from.
 */
fun outline(root: ASTNode, model: DotModel): List<OutlineEntry> =
    listOfNotNull(root.findChildByType(DotElementTypes.GRAPH)?.let(OutlineBuilder(model)::graph))

/** Where the nodes of an outline start. */
fun nodeStarts(entries: List<OutlineEntry>): Set<Int> =
    entries.flatMap { if (it.kind == OutlineKind.NODE) listOf(it.start) else nodeStarts(it.children).toList() }.toSet()

/** What folds, with the text the editor shows in its place. */
enum class FoldKind(val placeholder: String) { BLOCK("{...}"), LIST("[...]"), COMMENT("/*...*/") }

/** A region that folds: from its opener to the end of its closer, and the 0-based lines of the two. */
data class Fold(val kind: FoldKind, val start: Int, val end: Int, val startLine: Int, val endLine: Int)

private const val NEWLINE = '\n'

/** The closer of each opener, and what the pair folds. */
private val OPENERS = mapOf(
    DotTokenKind.LEFT_BRACE to (DotTokenKind.RIGHT_BRACE to FoldKind.BLOCK),
    DotTokenKind.LEFT_BRACKET to (DotTokenKind.RIGHT_BRACKET to FoldKind.LIST),
)
private val CLOSERS = OPENERS.values.map { it.first }.toSet()

private class Opener(val closer: DotTokenKind, val kind: FoldKind, val offset: Int, val line: Int)

private class Folder(private val text: CharSequence) {
    private val open = ArrayDeque<Opener>()
    private val found = mutableListOf<Fold>()
    private var line = 0

    fun feed(token: DotToken) {
        val opener = OPENERS[token.kind]
        if (opener != null) open.addLast(Opener(opener.first, opener.second, token.start, line)) else if (token.kind in CLOSERS) close(token)
        val startLine = line
        line += (token.start until token.end).count { text[it] == NEWLINE }
        if (token.kind == DotTokenKind.BLOCK_COMMENT) add(Fold(FoldKind.COMMENT, token.start, token.end, startLine, line))
    }

    /**
     * A closer ends the nearest opener of its kind; openers inside that one were never closed and fold nothing.
     * A closer without an opener is passed over.
     */
    private fun close(closer: DotToken) {
        val index = open.indexOfLast { it.closer == closer.kind }
        if (index < 0) return
        val opener = open[index]
        while (open.size > index) open.removeLast()
        add(Fold(opener.kind, opener.offset, closer.end, opener.line, line))
    }

    private fun add(fold: Fold) {
        if (fold.endLine > fold.startLine) found += fold
    }

    /** The folds in the order of their openers. */
    fun result(): List<Fold> = found.sortedBy { it.start }
}

/**
 * The folds of a text, in the order of the text: a `{ }` block, a `[ ]` list and a block comment, when they span
 * more than one line. Read from the tokens alone, so a text with syntax errors folds as far as its brackets pair
 * up, and so does what follows the graph. Lines end at `\n`.
 */
fun folds(text: CharSequence): List<Fold> {
    val folder = Folder(text)
    DotScanner(text).tokens().forEach(folder::feed)
    return folder.result()
}
