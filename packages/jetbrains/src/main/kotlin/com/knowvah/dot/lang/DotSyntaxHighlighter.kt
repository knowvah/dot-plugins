// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.lexer.Lexer
import com.intellij.openapi.editor.DefaultLanguageHighlighterColors
import com.intellij.openapi.editor.HighlighterColors
import com.intellij.openapi.editor.colors.TextAttributesKey
import com.intellij.openapi.editor.colors.TextAttributesKey.createTextAttributesKey
import com.intellij.openapi.fileTypes.SyntaxHighlighterBase
import com.intellij.psi.tree.IElementType

/**
 * What a DOT file is coloured by. Each key falls back to a colour every theme has, so DOT follows the theme until
 * the user changes a key on the colour scheme's page for DOT.
 */
object DotColors {
    val KEYWORD: TextAttributesKey = createTextAttributesKey("DOT_KEYWORD", DefaultLanguageHighlighterColors.KEYWORD)
    val IDENTIFIER: TextAttributesKey = createTextAttributesKey("DOT_IDENTIFIER", DefaultLanguageHighlighterColors.IDENTIFIER)
    val NUMBER: TextAttributesKey = createTextAttributesKey("DOT_NUMBER", DefaultLanguageHighlighterColors.NUMBER)
    val STRING: TextAttributesKey = createTextAttributesKey("DOT_STRING", DefaultLanguageHighlighterColors.STRING)

    /** An HTML-like label, `<...>`, which is one token: what is inside it is not read. */
    val HTML: TextAttributesKey = createTextAttributesKey("DOT_HTML", DefaultLanguageHighlighterColors.MARKUP_TAG)

    /** The three kinds of comment: to the end of the line after two slashes or a hash, and between slash and star. */
    val COMMENT: TextAttributesKey = createTextAttributesKey("DOT_COMMENT", DefaultLanguageHighlighterColors.LINE_COMMENT)

    /** The two edge operators, `=`, `:` and `+`. */
    val OPERATOR: TextAttributesKey = createTextAttributesKey("DOT_OPERATOR", DefaultLanguageHighlighterColors.OPERATION_SIGN)
    val BRACES: TextAttributesKey = createTextAttributesKey("DOT_BRACES", DefaultLanguageHighlighterColors.BRACES)
    val BRACKETS: TextAttributesKey = createTextAttributesKey("DOT_BRACKETS", DefaultLanguageHighlighterColors.BRACKETS)
    val SEMICOLON: TextAttributesKey = createTextAttributesKey("DOT_SEMICOLON", DefaultLanguageHighlighterColors.SEMICOLON)
    val COMMA: TextAttributesKey = createTextAttributesKey("DOT_COMMA", DefaultLanguageHighlighterColors.COMMA)
    val BAD_CHARACTER: TextAttributesKey = createTextAttributesKey("DOT_BAD_CHARACTER", HighlighterColors.BAD_CHARACTER)

    /** Every key, in the order a list of them is shown in. */
    val ALL: List<TextAttributesKey> =
        listOf(KEYWORD, IDENTIFIER, NUMBER, STRING, HTML, COMMENT, OPERATOR, BRACES, BRACKETS, SEMICOLON, COMMA, BAD_CHARACTER)

    private val BY_KIND: Map<DotTokenKind, TextAttributesKey> = buildMap {
        DotTokenKind.KEYWORDS.values.forEach { put(it, KEYWORD) }
        put(DotTokenKind.IDENTIFIER, IDENTIFIER)
        put(DotTokenKind.NUMERAL, NUMBER)
        put(DotTokenKind.QUOTED_STRING, STRING)
        put(DotTokenKind.HTML_STRING, HTML)
        listOf(DotTokenKind.LINE_COMMENT, DotTokenKind.BLOCK_COMMENT, DotTokenKind.HASH_COMMENT).forEach { put(it, COMMENT) }
        listOf(DotTokenKind.DIRECTED_EDGE, DotTokenKind.UNDIRECTED_EDGE, DotTokenKind.EQUALS, DotTokenKind.COLON, DotTokenKind.PLUS)
            .forEach { put(it, OPERATOR) }
        listOf(DotTokenKind.LEFT_BRACE, DotTokenKind.RIGHT_BRACE).forEach { put(it, BRACES) }
        listOf(DotTokenKind.LEFT_BRACKET, DotTokenKind.RIGHT_BRACKET).forEach { put(it, BRACKETS) }
        put(DotTokenKind.SEMICOLON, SEMICOLON)
        put(DotTokenKind.COMMA, COMMA)
        put(DotTokenKind.BAD_CHARACTER, BAD_CHARACTER)
    }

    /** The key of a kind of token; null for white space, which has no colour. */
    fun of(kind: DotTokenKind): TextAttributesKey? = BY_KIND[kind]
}

/** Colours a DOT file token by token, with the lexer the shared fixtures hold to the TypeScript one. */
class DotSyntaxHighlighter : SyntaxHighlighterBase() {
    override fun getHighlightingLexer(): Lexer = DotLexer()

    override fun getTokenHighlights(tokenType: IElementType): Array<TextAttributesKey> =
        pack(DotTokenTypes.kindOf(tokenType)?.let(DotColors::of))
}
