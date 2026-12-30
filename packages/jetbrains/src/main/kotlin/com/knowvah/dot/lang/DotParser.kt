// SPDX-License-Identifier: MIT
/**
 * The DOT parser: recursive descent, one function per rule of the grammar. It never fails and never stops early:
 * a text that is not DOT still gives a tree that holds every token, with the errors it met.
 *
 * It mirrors `packages/language/src/parser.ts` rule for rule, and [Tokens] mirrors the `TreeBuilder` of `tree.ts`
 * there; read those files for the grammar and for why each rule recovers as it does. The shared `syntax` fixtures
 * hold the two together: both parsers put the first error at the same offset.
 */
package com.knowvah.dot.lang

import com.intellij.lang.ASTNode
import com.intellij.lang.PsiBuilder
import com.intellij.lang.PsiParser
import com.intellij.psi.tree.IElementType
import com.intellij.psi.tree.TokenSet

/** A body nested deeper than this is kept unparsed, so that no text can exhaust the stack. */
const val MAX_NESTING = 256

private const val BLOCK_COMMENT_MARKS = 4

/** What the parser says. The wording is the TypeScript parser's; only where the first error starts is shared. */
private object Messages {
    const val GRAPH_EXPECTED = "A DOT file starts with \"graph\" or \"digraph\"."
    const val GRAPH_KEYWORD_EXPECTED = "Expected \"graph\" or \"digraph\" after \"strict\"."
    const val LEFT_BRACE_EXPECTED = "Expected \"{\"."
    const val RIGHT_BRACE_EXPECTED = "This \"{\" is never closed: expected \"}\"."
    const val STATEMENT_EXPECTED = "Expected a node, an edge, an attribute or a subgraph."
    const val LIST_EXPECTED = "Expected \"[\" and a list of attributes."
    const val RIGHT_BRACKET_EXPECTED = "This \"[\" is never closed: expected \"]\"."
    const val ATTRIBUTE_EXPECTED = "Expected an attribute, \"name=value\"."
    const val EQUALS_EXPECTED = "Expected \"=\" and a value."
    const val VALUE_EXPECTED = "Expected a value after \"=\"."
    const val OPERAND_EXPECTED = "Expected a node or a subgraph after the edge operator."
    const val NODE_EXPECTED = "Expected a node after \",\"."
    const val PORT_EXPECTED = "Expected a port or a compass point after \":\"."
    const val STRING_EXPECTED = "Expected a string after \"+\"."
    const val UNCLOSED_STRING = "This string has no closing quote."
    const val UNCLOSED_HTML = "This HTML-like string has no closing \">\"."
    const val UNCLOSED_COMMENT = "This comment has no closing \"*/\"."
}

private fun type(kind: DotTokenKind): IElementType = DotTokenTypes.of(kind)

private fun types(vararg kinds: DotTokenKind): TokenSet = TokenSet.create(*kinds.map(::type).toTypedArray())

private val STRING = types(DotTokenKind.QUOTED_STRING, DotTokenKind.HTML_STRING)
private val ID_START = TokenSet.orSet(types(DotTokenKind.IDENTIFIER, DotTokenKind.NUMERAL), STRING)
private val ATTRIBUTE_KEYWORD = types(DotTokenKind.GRAPH, DotTokenKind.NODE, DotTokenKind.EDGE)
private val SIMPLE_START = TokenSet.orSet(ID_START, types(DotTokenKind.SUBGRAPH, DotTokenKind.LEFT_BRACE))
private val STATEMENT_START = TokenSet.orSet(SIMPLE_START, ATTRIBUTE_KEYWORD)
private val GRAPH_START = types(DotTokenKind.STRICT, DotTokenKind.GRAPH, DotTokenKind.DIGRAPH)
private val GRAPH_KEYWORD = types(DotTokenKind.GRAPH, DotTokenKind.DIGRAPH)
private val EDGE_OPERATOR = types(DotTokenKind.DIRECTED_EDGE, DotTokenKind.UNDIRECTED_EDGE)

/** After an attribute without a value, these say the list goes on; anything else, that it was never closed. */
private val AFTER_BARE_NAME = types(DotTokenKind.RIGHT_BRACKET, DotTokenKind.COMMA)

/** Tokens that cannot be in a list: where one shows up, or the text ends, the list was never closed. */
private val NOT_IN_LIST = TokenSet.orSet(
    types(DotTokenKind.LEFT_BRACE, DotTokenKind.RIGHT_BRACE, DotTokenKind.SUBGRAPH, DotTokenKind.NODE, DotTokenKind.EDGE),
    GRAPH_START,
    EDGE_OPERATOR,
)
private val LIST_SEPARATOR = types(DotTokenKind.COMMA, DotTokenKind.SEMICOLON)
private val ENDS_JUNK_IN_BODY = TokenSet.orSet(STATEMENT_START, types(DotTokenKind.SEMICOLON, DotTokenKind.RIGHT_BRACE))
private val ENDS_JUNK_IN_LIST = TokenSet.orSet(ID_START, types(DotTokenKind.RIGHT_BRACKET), LIST_SEPARATOR, NOT_IN_LIST)

/** What to say about a token that lacks its end, by the type the parser's lexer gives it. */
private val UNTERMINATED_MESSAGES: Map<IElementType, String> = mapOf(
    type(DotTokenKind.QUOTED_STRING) to Messages.UNCLOSED_STRING,
    type(DotTokenKind.HTML_STRING) to Messages.UNCLOSED_HTML,
    DotElementTypes.UNCLOSED_COMMENT to Messages.UNCLOSED_COMMENT,
)

/** A quoted string ends at a quote that an even number of backslashes precedes: each pair is one backslash. */
private fun quoteCloses(tokenText: CharSequence): Boolean {
    val last = tokenText.length - 1
    if (last < 1 || tokenText[last] != '"') return false
    var backslashes = 0
    while (tokenText[last - 1 - backslashes] == '\\') backslashes++
    return backslashes % 2 == 0
}

/** The lexer ends an HTML string where its brackets first balance, so a closed one has as many `>` as `<`. */
private fun htmlCloses(tokenText: CharSequence): Boolean = tokenText.count { it == '<' } == tokenText.count { it == '>' }

/**
 * True for a quoted string, an HTML string or a block comment that ran to the end of the text without its end.
 * [tokenText] is the text of the whole token, as the lexer gives it.
 */
fun isUnterminated(kind: DotTokenKind, tokenText: CharSequence): Boolean = when (kind) {
    DotTokenKind.QUOTED_STRING -> !quoteCloses(tokenText)
    DotTokenKind.HTML_STRING -> !htmlCloses(tokenText)
    DotTokenKind.BLOCK_COMMENT -> tokenText.length < BLOCK_COMMENT_MARKS || !tokenText.endsWith("*/")
    else -> false
}

/**
 * The platform's builder as the rules use it. It adds what `TreeBuilder` does in TypeScript: one report for one
 * place where something is missing, and none after a string or comment that has swallowed the rest of the text.
 */
private class Tokens(private val builder: PsiBuilder) {
    private val textLength = builder.originalText.length

    /** The end of the last token taken: where a missing token is reported. */
    private var lastEnd = 0

    /** Where the error reported last starts. */
    private var lastErrorStart = -1

    /** True once a string or comment without its end was reported. */
    private var swallowed = false

    /** The type of the token [steps] ahead of the next one, white space and comments not counted; null at the end. */
    fun look(steps: Int = 0): IElementType? = builder.lookAhead(steps)

    /**
     * True when no token is left. Asking also moves the builder past the white space and comments that close the
     * text, which it wants done before the file's node is closed; the last rule, `trailing`, asks.
     */
    fun atEnd(): Boolean = builder.eof()

    fun at(kind: DotTokenKind, steps: Int = 0): Boolean = look(steps) == type(kind)

    fun at(set: TokenSet, steps: Int = 0): Boolean = set.contains(look(steps))

    /** Start a node. What the rules take until `done` on the marker becomes its children. */
    fun open(): PsiBuilder.Marker = builder.mark()

    /** What to say about the next token when it lacks its end. Only the last token of a text can. */
    private fun unterminatedMessage(): String? {
        val tokenType = builder.tokenType
        val tokenText = builder.tokenText.orEmpty()
        val message = UNTERMINATED_MESSAGES[tokenType]
        if (message == null || builder.currentOffset + tokenText.length != textLength) return null
        // An unclosed comment has no kind: the lexer has made it one because it lacks its end.
        val kind = DotTokenTypes.kindOf(tokenType) ?: return message
        return message.takeIf { isUnterminated(kind, tokenText) }
    }

    /** Take the next token into the open node. A string without its end is reported, unless [quiet]. */
    fun take(quiet: Boolean = false) {
        val start = builder.currentOffset
        val message = if (quiet) null else unterminatedMessage()
        lastEnd = start + builder.tokenText.orEmpty().length
        if (message == null) return builder.advanceLexer()
        val error = builder.mark()
        builder.advanceLexer()
        error.error(message)
        unterminated(start)
    }

    private fun unterminated(start: Int) {
        swallowed = true
        lastErrorStart = start
    }

    /**
     * Report that something is missing here: after the last token taken, where the platform puts an error without
     * text. One place gets one such report, the first; after a string or comment without its end, none.
     */
    fun missing(message: String) {
        if (swallowed || lastErrorStart == lastEnd) return
        builder.error(message)
        lastErrorStart = lastEnd
    }

    /**
     * Put the next token, and those after it up to one of [stop] or the end, into an error. The caller makes sure
     * there is a next token.
     */
    fun skip(message: String, stop: TokenSet) {
        val start = builder.currentOffset
        val unterminated = unterminatedMessage()
        val error = builder.mark()
        do take(quiet = true) while (!atEnd() && !at(stop))
        error.error(unterminated ?: message)
        if (unterminated == null) lastErrorStart = start else unterminated(start)
    }
}

/** The rules of the grammar, in the order and under the names of `parser.ts`. */
private class Rules(private val tokens: Tokens) {
    private var depth = 0

    /** file : graph? trailing. A text of white space and comments is a valid, empty file. */
    fun file() {
        if (!tokens.atEnd() && !tokens.at(GRAPH_START)) tokens.skip(Messages.GRAPH_EXPECTED, GRAPH_START)
        if (tokens.at(GRAPH_START)) graph()
        trailing()
    }

    /** What follows the graph. Graphviz reads one graph and stops, so nothing here is an error. */
    private fun trailing() {
        if (tokens.atEnd()) return
        val node = tokens.open()
        while (!tokens.atEnd()) tokens.take(quiet = true)
        node.done(DotElementTypes.TRAILING)
    }

    /** graph : 'strict'? ('graph' | 'digraph') id? body */
    private fun graph() {
        val node = tokens.open()
        if (tokens.at(DotTokenKind.STRICT)) tokens.take()
        if (tokens.at(GRAPH_KEYWORD)) tokens.take() else tokens.missing(Messages.GRAPH_KEYWORD_EXPECTED)
        if (tokens.at(ID_START)) id()
        if (!tokens.at(DotTokenKind.LEFT_BRACE) && !tokens.atEnd()) {
            tokens.skip(Messages.LEFT_BRACE_EXPECTED, types(DotTokenKind.LEFT_BRACE))
        }
        body()
        node.done(DotElementTypes.GRAPH)
    }

    /** body : '{' (statement ';'?)* '}' */
    private fun body() {
        if (!tokens.at(DotTokenKind.LEFT_BRACE)) return tokens.missing(Messages.LEFT_BRACE_EXPECTED)
        val node = tokens.open()
        tokens.take()
        if (depth >= MAX_NESTING) {
            unparsed()
        } else {
            depth++
            statements()
            depth--
        }
        if (tokens.at(DotTokenKind.RIGHT_BRACE)) tokens.take() else tokens.missing(Messages.RIGHT_BRACE_EXPECTED)
        node.done(DotElementTypes.BODY)
    }

    /**
     * The inside of a body that is nested too deep to parse: its tokens up to the closing brace, as they are.
     * Nothing in it is reported, since Graphviz may well accept it.
     */
    private fun unparsed() {
        var open = 0
        while (!tokens.atEnd()) {
            if (tokens.at(DotTokenKind.LEFT_BRACE)) open++ else if (tokens.at(DotTokenKind.RIGHT_BRACE) && open-- == 0) return
            tokens.take(quiet = true)
        }
    }

    private fun statements() {
        while (!tokens.at(DotTokenKind.RIGHT_BRACE) && !tokens.atEnd()) {
            if (tokens.at(STATEMENT_START)) statement() else tokens.skip(Messages.STATEMENT_EXPECTED, ENDS_JUNK_IN_BODY)
            if (tokens.at(DotTokenKind.SEMICOLON)) tokens.take()
        }
    }

    /** statement : attributeStatement | attribute | compound */
    private fun statement() = when {
        tokens.at(ATTRIBUTE_KEYWORD) -> attributeStatement()
        attributeAhead() -> attribute()
        else -> compound()
    }

    /** How many tokens the id at the next token has: one, or strings joined by `+`. */
    private fun idLength(): Int {
        if (!tokens.at(STRING)) return 1
        var length = 1
        while (tokens.at(DotTokenKind.PLUS, length) && tokens.at(STRING, length + 1)) length += 2
        return length
    }

    /** True when the next tokens are an id and `=`. */
    private fun attributeAhead(): Boolean = tokens.at(ID_START) && tokens.at(DotTokenKind.EQUALS, idLength())

    /** attributeStatement : ('graph' | 'node' | 'edge') (id '=')? attributeList+ */
    private fun attributeStatement() {
        val node = tokens.open()
        tokens.take()
        if (attributeAhead()) {
            // A macro name, `graph name = [...]`. Graphviz accepts it and warns that it does nothing.
            id()
            tokens.take()
        }
        if (!tokens.at(DotTokenKind.LEFT_BRACKET)) tokens.missing(Messages.LIST_EXPECTED)
        attributeLists()
        node.done(DotElementTypes.ATTRIBUTE_STATEMENT)
    }

    private fun attributeLists() {
        while (tokens.at(DotTokenKind.LEFT_BRACKET)) attributeList()
    }

    /** attributeList : '[' (attribute (';' | ',')?)* ']' */
    private fun attributeList() {
        val node = tokens.open()
        tokens.take()
        while (listItem()) {
            if (tokens.at(LIST_SEPARATOR)) tokens.take()
        }
        node.done(DotElementTypes.ATTRIBUTE_LIST)
    }

    /** One item of a list. False when the list is over: closed, or given up as never closed. */
    private fun listItem(): Boolean {
        if (tokens.at(DotTokenKind.RIGHT_BRACKET)) {
            tokens.take()
            return false
        }
        if (tokens.at(ID_START)) return listAttribute()
        if (tokens.atEnd() || tokens.at(NOT_IN_LIST)) {
            tokens.missing(Messages.RIGHT_BRACKET_EXPECTED)
            return false
        }
        tokens.skip(Messages.ATTRIBUTE_EXPECTED, ENDS_JUNK_IN_LIST)
        return true
    }

    /**
     * An attribute in a list. A name without `=` is an attribute without a value when the list goes on after
     * it; otherwise it is the start of the next statement, and the list was never closed.
     */
    private fun listAttribute(): Boolean {
        if (attributeAhead()) {
            attribute()
            return true
        }
        if (!tokens.at(AFTER_BARE_NAME, idLength())) {
            tokens.missing(Messages.RIGHT_BRACKET_EXPECTED)
            return false
        }
        val node = tokens.open()
        id()
        tokens.missing(Messages.EQUALS_EXPECTED)
        node.done(DotElementTypes.ATTRIBUTE)
        return true
    }

    /** attribute : id '=' id. The caller has seen the id and the `=`. */
    private fun attribute() {
        val node = tokens.open()
        id()
        tokens.take()
        if (tokens.at(ID_START)) id() else tokens.missing(Messages.VALUE_EXPECTED)
        node.done(DotElementTypes.ATTRIBUTE)
    }

    /** compound : simple (edgeop simple)* attributeList* */
    private fun compound() {
        val node = tokens.open()
        val kind = operands()
        attributeLists()
        node.done(kind)
    }

    /** The nodes and subgraphs of a statement and the edge operators between them; the kind of statement. */
    private fun operands(): IElementType {
        val alone = if (simple()) DotElementTypes.SUBGRAPH_STATEMENT else DotElementTypes.NODE_STATEMENT
        if (!tokens.at(EDGE_OPERATOR)) return alone
        while (tokens.at(EDGE_OPERATOR)) {
            tokens.take()
            // After a missing operand the chain goes on if another operator follows: `a -> -> b` is one error.
            if (tokens.at(SIMPLE_START)) simple() else tokens.missing(Messages.OPERAND_EXPECTED)
        }
        return DotElementTypes.EDGE_STATEMENT
    }

    /** simple : subgraph | nodeId (',' nodeId)*. True for a subgraph. */
    private fun simple(): Boolean {
        if (!tokens.at(ID_START)) {
            subgraph()
            return true
        }
        nodeId()
        while (tokens.at(DotTokenKind.COMMA)) {
            tokens.take()
            if (!tokens.at(ID_START)) {
                tokens.missing(Messages.NODE_EXPECTED)
                break
            }
            nodeId()
        }
        return false
    }

    /** subgraph : ('subgraph' id?)? body */
    private fun subgraph() {
        val node = tokens.open()
        if (tokens.at(DotTokenKind.SUBGRAPH)) {
            tokens.take()
            if (tokens.at(ID_START)) id()
        }
        body()
        node.done(DotElementTypes.SUBGRAPH)
    }

    /** nodeId : id (':' id (':' id)?)? */
    private fun nodeId() {
        val node = tokens.open()
        id()
        var part = 0
        while (part < 2 && tokens.at(DotTokenKind.COLON)) {
            tokens.take()
            if (!tokens.at(ID_START)) {
                tokens.missing(Messages.PORT_EXPECTED)
                break
            }
            id()
            part++
        }
        node.done(DotElementTypes.NODE_ID)
    }

    /** id : identifier | numeral | string ('+' string)* */
    private fun id() {
        val node = tokens.open()
        val joins = tokens.at(STRING)
        tokens.take()
        while (joins && tokens.at(DotTokenKind.PLUS)) {
            tokens.take()
            if (!tokens.at(STRING)) {
                tokens.missing(Messages.STRING_EXPECTED)
                break
            }
            tokens.take()
        }
        node.done(DotElementTypes.ID)
    }
}

/** The parser the platform calls. Every token of the text ends up in the tree. */
class DotParser : PsiParser {
    override fun parse(root: IElementType, builder: PsiBuilder): ASTNode {
        val file = builder.mark()
        Rules(Tokens(builder)).file()
        file.done(root)
        return builder.treeBuilt
    }
}
