// SPDX-License-Identifier: MIT
/**
 * What can be typed at a cursor. The place is decided from the tokens before the cursor, never from a finished
 * tree: while someone types, the text is usually broken. The IDE filters by the typed word itself, so the answer
 * is the whole set for the place. Plain functions, the same as `packages/language/src/completion.ts`.
 */
package com.knowvah.dot.completion

import com.knowvah.dot.lang.DotScanner
import com.knowvah.dot.lang.DotToken
import com.knowvah.dot.lang.DotTokenKind
import com.knowvah.dot.lang.isUnterminated
import com.knowvah.dot.lang.model.AttributeInfo
import com.knowvah.dot.lang.model.DotIds
import com.knowvah.dot.lang.model.DotPlace
import com.knowvah.dot.lang.model.DotTable
import com.knowvah.dot.lang.model.NodeOccurrence
import com.knowvah.dot.lang.model.fitsPlace
import com.knowvah.dot.lang.model.isClusterName

enum class CompletionKind(val id: String) {
    KEYWORD("keyword"),
    ATTRIBUTE("attribute"),
    VALUE("value"),
    NODE("node"),
    COMPASS("compass"),
}

/** One thing that fits. [label] is the text to insert; a node name comes with the quotes it needs. */
data class DotCompletion(val label: String, val kind: CompletionKind)

/** The characters after which the list opens without being asked, as in the VS Code extension. */
val AUTO_POPUP_CHARACTERS: Set<Char> = setOf('=', '[', ',', ':', '>', '-')

private val KEYWORDS = DotTokenKind.KEYWORDS.values.toSet()
private val ID_TYPES = setOf(DotTokenKind.IDENTIFIER, DotTokenKind.NUMERAL, DotTokenKind.QUOTED_STRING, DotTokenKind.HTML_STRING)

/** A token that is still being typed when the cursor stands right after it. */
private val WORD_TYPES = KEYWORDS + DotTokenKind.IDENTIFIER + DotTokenKind.NUMERAL

/** A comment that runs to the end of its line: the cursor at its end is still in it. */
private val LINE_COMMENTS = setOf(DotTokenKind.LINE_COMMENT, DotTokenKind.HASH_COMMENT)
private val TRIVIA = LINE_COMMENTS + DotTokenKind.BLOCK_COMMENT + DotTokenKind.WHITESPACE

/** The cursor inside one of these does not change what the tokens before it say. */
private val TRANSPARENT_INSIDE = WORD_TYPES + DotTokenKind.WHITESPACE
private val EDGE_OPERATORS = setOf(DotTokenKind.DIRECTED_EDGE, DotTokenKind.UNDIRECTED_EDGE)

/** As in the parser: a list that meets one of these was never closed. */
private val ENDS_LIST = KEYWORDS + EDGE_OPERATORS + DotTokenKind.LEFT_BRACE + DotTokenKind.RIGHT_BRACE

/** After one of these a statement goes on with a node, a subgraph or a value. */
private val BEFORE_OPERAND = EDGE_OPERATORS + DotTokenKind.COLON + DotTokenKind.PLUS + DotTokenKind.EQUALS

/** In a list, a name can follow one of these. */
private val BEFORE_NAME_IN_LIST = setOf(DotTokenKind.LEFT_BRACKET, DotTokenKind.COMMA, DotTokenKind.SEMICOLON)

/** In a body, something else than a new statement follows one of these. */
private val NOT_BEFORE_STATEMENT = setOf(DotTokenKind.GRAPH, DotTokenKind.NODE, DotTokenKind.EDGE, DotTokenKind.PLUS)

private val FILE_START_KEYWORDS = listOf("strict", "graph", "digraph")
private val AFTER_STRICT_KEYWORDS = listOf("graph", "digraph")
private val STATEMENT_KEYWORDS = listOf("node", "edge", "graph", "subgraph")

private val table: DotTable get() = DotTable.shared
private val COLOR_NAMES: List<String> by lazy { table.x11.keys.toList() }

/** The values of an attribute that come from a list of the table: by the attribute's name, then by its type. */
private val VALUES_BY_NAME: Map<String, List<String>> by lazy {
    mapOf("shape" to table.shapes, "style" to table.styles, "layout" to table.engines)
}
private val VALUES_BY_TYPE: Map<String?, List<String>> by lazy {
    mapOf("arrowType" to table.arrows, "color" to COLOR_NAMES, "colorList" to COLOR_NAMES)
}

private fun labelled(labels: List<String>, kind: CompletionKind): List<DotCompletion> = labels.map { DotCompletion(it, kind) }

private fun valuesOf(info: AttributeInfo): List<String> =
    VALUES_BY_NAME[info.name] ?: VALUES_BY_TYPE[info.type] ?: info.values ?: emptyList()

private fun attributesFor(place: DotPlace): List<DotCompletion> =
    labelled(table.attributes.filter { fitsPlace(place, it.appliesTo) }.map { it.name }, CompletionKind.ATTRIBUTE)

/**
 * True when the values offered are colours: every one of them is a colour name. `style` also has `invis`, which
 * is a colour name too, and its values are not colours.
 */
fun areColors(completions: List<DotCompletion>): Boolean =
    completions.isNotEmpty() && completions.all { it.kind == CompletionKind.VALUE && it.label in table.x11 }

/** The head of a subgraph in progress: [name] is null right after `subgraph`, the name's text after its name. */
private class SubgraphHead(val name: String?)

/** A body that is open at the cursor, and what its statement in progress holds so far. */
private class Frame(val place: DotPlace) {
    /** The first token of the statement, or null at its start. */
    var first: DotTokenKind? = null
    var hasEdge = false

    /** True where a node, a subgraph or a value must come next: at the start, after `->`, `:`, `+` and `=`. */
    var expectsOperand = true

    /** Null outside the head of a subgraph. */
    var subgraph: SubgraphHead? = null

    /** The next statement of the same body starts. */
    fun restart() {
        first = null
        hasEdge = false
        expectsOperand = true
        subgraph = null
    }
}

/** `graph [` belongs to the body, `node [` and `edge [` to nodes and edges, any other list to its statement. */
private fun listPlaceOf(frame: Frame): DotPlace = when (frame.first) {
    DotTokenKind.NODE -> DotPlace.NODE
    DotTokenKind.EDGE -> DotPlace.EDGE
    DotTokenKind.GRAPH -> frame.place
    else -> if (frame.hasEdge) DotPlace.EDGE else DotPlace.NODE
}

/**
 * Follows the significant tokens before the cursor: which bodies are open, whether a list is open, and what the
 * statement in progress is. It keeps no tree and never fails.
 */
private class PlaceScanner(private val text: String) {
    val frames = ArrayDeque<Frame>()

    /** The place of the open list, or null outside a list. Lists do not nest. */
    var listPlace: DotPlace? = null

    /** True once the graph's body was opened, also after it was closed again. */
    var opened = false

    fun feed(token: DotToken) {
        if (listPlace != null) {
            if (token.kind !in ENDS_LIST) {
                if (token.kind == DotTokenKind.RIGHT_BRACKET) listPlace = null
                return
            }
            listPlace = null
        }
        val frame = frames.lastOrNull()
        if (frame != null) inBody(frame, token) else if (token.kind == DotTokenKind.LEFT_BRACE && !opened) open(DotPlace.GRAPH)
    }

    private fun open(place: DotPlace) {
        opened = true
        frames.addLast(Frame(place))
    }

    private fun inBody(frame: Frame, token: DotToken) {
        val kind = token.kind
        when {
            kind == DotTokenKind.LEFT_BRACE -> openSubgraph(frame)
            kind == DotTokenKind.RIGHT_BRACE -> frames.removeLast()
            kind == DotTokenKind.SEMICOLON -> frame.restart()
            kind == DotTokenKind.LEFT_BRACKET -> listPlace = listPlaceOf(frame)
            kind in BEFORE_OPERAND -> operator(frame, kind)
            kind in ID_TYPES -> id(frame, token)
            kind in WORD_TYPES -> keyword(frame, kind)
        }
    }

    private fun operator(frame: Frame, kind: DotTokenKind) {
        if (kind in EDGE_OPERATORS) frame.hasEdge = true
        frame.expectsOperand = true
        frame.subgraph = null
    }

    /** The start of a node or subgraph. Where none was expected, it starts the next statement. */
    private fun operand(frame: Frame, kind: DotTokenKind) {
        if (!frame.expectsOperand) frame.restart()
        if (frame.first == null) frame.first = kind
        frame.expectsOperand = false
        frame.subgraph = null
    }

    private fun keyword(frame: Frame, kind: DotTokenKind) {
        operand(frame, kind)
        if (kind == DotTokenKind.SUBGRAPH) frame.subgraph = SubgraphHead(null)
    }

    private fun id(frame: Frame, token: DotToken) {
        val head = frame.subgraph
        if (head != null && head.name == null) {
            frame.subgraph = SubgraphHead(DotIds.idText(text.substring(token.start, token.end)))
        } else {
            operand(frame, token.kind)
        }
    }

    /** `subgraph name {` and `subgraph {` go on with the statement; a `{` alone is an operand like a node. */
    private fun openSubgraph(frame: Frame) {
        val name = frame.subgraph?.name
        if (frame.subgraph == null) operand(frame, DotTokenKind.LEFT_BRACE)
        frame.subgraph = null
        open(if (name != null && isClusterName(name)) DotPlace.CLUSTER else DotPlace.SUBGRAPH)
    }
}

/** The significant tokens that end before the cursor, and the token the cursor is inside of, if any. */
private class Cursor(val before: List<DotToken>, val inside: DotToken?)

/** True when the cursor at the very end of [token] is still in it. */
private fun isOpenAtEnd(token: DotToken, text: String): Boolean =
    token.kind in WORD_TYPES || token.kind in LINE_COMMENTS || isUnterminated(token.kind, text.subSequence(token.start, token.end))

private fun cursorIn(text: String, offset: Int): Cursor {
    val scanner = DotScanner(text)
    val before = mutableListOf<DotToken>()
    var start = 0
    while (start < text.length && start < offset) {
        val token = scanner.tokenAt(start)
        if (offset < token.end || (offset == token.end && isOpenAtEnd(token, text))) return Cursor(before, token)
        if (token.kind !in TRIVIA) before += token
        start = token.end
    }
    return Cursor(before, null)
}

/** Answers for one cursor. [before] holds the significant tokens that end before the cursor. */
private class Completer(
    private val text: String,
    private val offset: Int,
    private val before: List<DotToken>,
    private val nodesOfText: () -> List<NodeOccurrence>,
) {
    private val last: DotToken? = before.lastOrNull()
    private val secondLast: DotToken? = before.getOrNull(before.size - 2)

    /** The values of the attribute whose name stands before the `=` that ends [before]. */
    fun values(): List<DotCompletion> {
        val name = secondLast
        if (last?.kind != DotTokenKind.EQUALS || name == null || name.kind !in ID_TYPES) return emptyList()
        val info = table.attribute(DotIds.idText(text.substring(name.start, name.end))) ?: return emptyList()
        return labelled(valuesOf(info), CompletionKind.VALUE)
    }

    fun complete(): List<DotCompletion> {
        val scanner = PlaceScanner(text)
        before.forEach(scanner::feed)
        if (last?.kind == DotTokenKind.EQUALS) return values()
        scanner.listPlace?.let { return inList(it) }
        val frame = scanner.frames.lastOrNull() ?: return outside(scanner.opened)
        return inBody(frame)
    }

    /** Before the graph's body. After it, and between the graph's keyword and its body, nothing fits. */
    private fun outside(opened: Boolean): List<DotCompletion> {
        if (opened || before.size > 1) return emptyList()
        if (last == null) return labelled(FILE_START_KEYWORDS, CompletionKind.KEYWORD)
        return if (last.kind == DotTokenKind.STRICT) labelled(AFTER_STRICT_KEYWORDS, CompletionKind.KEYWORD) else emptyList()
    }

    /** A name can start a list, follow a separator, or follow a value with only white space between. */
    private fun inList(place: DotPlace): List<DotCompletion> {
        val afterValue = secondLast?.kind == DotTokenKind.EQUALS
        return if (last?.kind in BEFORE_NAME_IN_LIST || afterValue) attributesFor(place) else emptyList()
    }

    private fun inBody(frame: Frame): List<DotCompletion> {
        val kind = last?.kind
        if (kind in EDGE_OPERATORS) return nodes()
        if (kind == DotTokenKind.COLON) return labelled(table.compass, CompletionKind.COMPASS)
        if (frame.subgraph != null || kind in NOT_BEFORE_STATEMENT) return emptyList()
        return labelled(STATEMENT_KEYWORDS, CompletionKind.KEYWORD) + attributesFor(frame.place) + nodes()
    }

    /** The nodes of the text, each once, without the one that is being typed at the cursor. */
    private fun nodes(): List<DotCompletion> {
        val labels = linkedSetOf<String>()
        for (node in nodesOfText()) {
            val typing = node.start < offset && offset <= node.end
            if (!typing) labels += if (node.html) node.name else DotIds.quoteIfNeeded(node.name)
        }
        return labelled(labels.toList(), CompletionKind.NODE)
    }
}

/**
 * What fits at [offset] in [text]: keywords, attribute names, values, node names or compass points. Empty inside
 * a comment, an HTML-like string, and a quoted string that is not the value of an attribute. [nodes] gives the
 * node occurrences of the text; it is asked only where node names fit.
 */
fun completionsAt(text: String, offset: Int, nodes: () -> List<NodeOccurrence>): List<DotCompletion> {
    val cursor = cursorIn(text, offset)
    val completer = Completer(text, offset, cursor.before, nodes)
    val inside = cursor.inside?.kind
    if (inside == null || inside in TRANSPARENT_INSIDE) return completer.complete()
    return if (inside == DotTokenKind.QUOTED_STRING) completer.values() else emptyList()
}
