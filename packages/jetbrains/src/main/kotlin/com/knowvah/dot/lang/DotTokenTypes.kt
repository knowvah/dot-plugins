// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.psi.TokenType
import com.intellij.psi.tree.IElementType
import com.intellij.psi.tree.TokenSet

/**
 * The kinds of token in DOT. [typeName] is the name in `packages/language/src/token.ts` and in the shared
 * fixtures; the order is the one of `TOKEN_TYPES` there.
 */
enum class DotTokenKind(val typeName: String) {
    STRICT("strict"),
    GRAPH("graph"),
    DIGRAPH("digraph"),
    SUBGRAPH("subgraph"),
    NODE("node"),
    EDGE("edge"),
    IDENTIFIER("identifier"),
    NUMERAL("numeral"),
    QUOTED_STRING("quotedString"),
    HTML_STRING("htmlString"),
    LEFT_BRACE("leftBrace"),
    RIGHT_BRACE("rightBrace"),
    LEFT_BRACKET("leftBracket"),
    RIGHT_BRACKET("rightBracket"),
    EQUALS("equals"),
    SEMICOLON("semicolon"),
    COMMA("comma"),
    COLON("colon"),
    PLUS("plus"),
    DIRECTED_EDGE("directedEdge"),
    UNDIRECTED_EDGE("undirectedEdge"),
    LINE_COMMENT("lineComment"),
    BLOCK_COMMENT("blockComment"),
    HASH_COMMENT("hashComment"),
    WHITESPACE("whitespace"),
    BAD_CHARACTER("badCharacter"),
    ;

    companion object {
        /** The six keywords, by their lower-case text. DOT reads them in any letter case. */
        val KEYWORDS: Map<String, DotTokenKind> = listOf(STRICT, GRAPH, DIGRAPH, SUBGRAPH, NODE, EDGE).associateBy { it.typeName }
    }
}

/** The element type of a kind of token. */
class DotTokenType(val kind: DotTokenKind) : IElementType(kind.typeName, DotLanguage)

/** One element type per kind of token, and the sets the platform asks for. */
object DotTokenTypes {
    /** White space and a bad character are the platform's own types, which its tree builder and highlighter know. */
    private val TYPES: Map<DotTokenKind, IElementType> = DotTokenKind.entries.associateWith { kind ->
        when (kind) {
            DotTokenKind.WHITESPACE -> TokenType.WHITE_SPACE
            DotTokenKind.BAD_CHARACTER -> TokenType.BAD_CHARACTER
            else -> DotTokenType(kind)
        }
    }
    private val KINDS: Map<IElementType, DotTokenKind> = TYPES.entries.associate { (kind, type) -> type to kind }

    fun of(kind: DotTokenKind): IElementType = TYPES.getValue(kind)

    /** The kind of a token type of this language; null for a type of another one. */
    fun kindOf(type: IElementType?): DotTokenKind? = KINDS[type]

    private fun setOf(vararg kinds: DotTokenKind): TokenSet = TokenSet.create(*kinds.map(::of).toTypedArray())

    val WHITE_SPACE: TokenSet = setOf(DotTokenKind.WHITESPACE)
    val COMMENTS: TokenSet = setOf(DotTokenKind.LINE_COMMENT, DotTokenKind.BLOCK_COMMENT, DotTokenKind.HASH_COMMENT)
    val STRINGS: TokenSet = setOf(DotTokenKind.QUOTED_STRING, DotTokenKind.HTML_STRING)
    val KEYWORDS: TokenSet = setOf(*DotTokenKind.KEYWORDS.values.toTypedArray())
}
