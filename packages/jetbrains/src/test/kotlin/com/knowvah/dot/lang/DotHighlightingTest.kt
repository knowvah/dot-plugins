package com.knowvah.dot.lang

import com.intellij.codeInsight.daemon.impl.HighlightInfo
import com.intellij.lang.annotation.HighlightSeverity
import com.intellij.openapi.editor.DefaultLanguageHighlighterColors
import com.intellij.openapi.editor.HighlighterColors
import com.intellij.openapi.editor.colors.TextAttributesKey
import com.intellij.openapi.editor.ex.EditorEx
import com.intellij.openapi.fileTypes.SyntaxHighlighterFactory
import com.intellij.testFramework.fixtures.BasePlatformTestCase

/** The highlighter as `plugin.xml` registers it, in a real editor. */
class DotHighlightingTest : BasePlatformTestCase() {
    /** Each token's text with the names of the keys the editor colours it by. */
    private fun colours(text: String): List<Pair<String, List<String>>> {
        myFixture.configureByText("a.dot", text)
        val iterator = (myFixture.editor as EditorEx).highlighter.createIterator(0)
        val found = mutableListOf<Pair<String, List<String>>>()
        while (!iterator.atEnd()) {
            found += text.substring(iterator.start, iterator.end) to iterator.textAttributesKeys.map { it.externalName }
            iterator.advance()
        }
        return found
    }

    fun testKeywordsStringsAndCommentsHaveTheirKeys() {
        val found = colours("digraph { a -> b // x\n \"s\" }").toMap()

        assertEquals(listOf("DOT_KEYWORD"), found["digraph"])
        assertEquals(listOf("DOT_STRING"), found["\"s\""])
        assertEquals(listOf("DOT_COMMENT"), found["// x"])
        assertEquals(listOf("DOT_OPERATOR"), found["->"])
        assertEquals(listOf("DOT_IDENTIFIER"), found["a"])
        assertEquals(listOf("DOT_BRACES"), found["{"])
        assertEquals(emptyList<String>(), found[" "])
    }

    fun testEveryTokenOfATextIsColouredAsTheLexerReadsIt() {
        val text = "strict graph G { node [x=1.5, y=<b>; z=\"q\"]; a:n -- b /* c */ # d\n @ }"

        val found = colours(text)

        assertEquals(text, found.joinToString("") { it.first })
        assertEquals(DotScanner(text).tokens().map { DotColors.of(it.kind)?.externalName }, found.map { it.second.singleOrNull() })
    }

    fun testTheFactoryGivesTheHighlighterForADotFile() {
        val file = myFixture.configureByText("a.gv", "graph {}").virtualFile

        assertTrue(SyntaxHighlighterFactory.getSyntaxHighlighter(DotLanguage, project, file) is DotSyntaxHighlighter)
        assertTrue(SyntaxHighlighterFactory.getSyntaxHighlighter(DotFileType, project, file) is DotSyntaxHighlighter)
    }

    /** New with the language: a file with broken syntax shows the parser's errors. */
    fun testAFileWithBrokenSyntaxShowsTheParsersError() {
        myFixture.configureByText("a.dot", "digraph { a -> ; b -> c }")

        val errors: List<HighlightInfo> = myFixture.doHighlighting(HighlightSeverity.ERROR)

        assertEquals(listOf("Expected a node or a subgraph after the edge operator."), errors.map { it.description })
        assertEquals(listOf(14), errors.map { it.startOffset })
    }

    fun testAValidFileShowsNoError() {
        myFixture.configureByText("a.dot", "// note\ndigraph G { a -> b [label=\"x\"] }")

        assertEquals(emptyList<HighlightInfo>(), myFixture.doHighlighting(HighlightSeverity.WEAK_WARNING))
    }

    // The keys, without an editor

    fun testEveryKindOfTokenButWhiteSpaceHasAKey() {
        assertEquals(listOf(DotTokenKind.WHITESPACE), DotTokenKind.entries.filter { DotColors.of(it) == null })
        assertEquals(setOf(DotColors.KEYWORD), DotTokenKind.KEYWORDS.values.map(DotColors::of).toSet())
        val expected = mapOf(
            DotTokenKind.IDENTIFIER to DotColors.IDENTIFIER, DotTokenKind.NUMERAL to DotColors.NUMBER, DotTokenKind.QUOTED_STRING to DotColors.STRING,
            DotTokenKind.HTML_STRING to DotColors.HTML, DotTokenKind.LEFT_BRACE to DotColors.BRACES, DotTokenKind.RIGHT_BRACE to DotColors.BRACES,
            DotTokenKind.LEFT_BRACKET to DotColors.BRACKETS, DotTokenKind.RIGHT_BRACKET to DotColors.BRACKETS, DotTokenKind.EQUALS to DotColors.OPERATOR,
            DotTokenKind.COLON to DotColors.OPERATOR, DotTokenKind.PLUS to DotColors.OPERATOR, DotTokenKind.DIRECTED_EDGE to DotColors.OPERATOR,
            DotTokenKind.UNDIRECTED_EDGE to DotColors.OPERATOR, DotTokenKind.SEMICOLON to DotColors.SEMICOLON, DotTokenKind.COMMA to DotColors.COMMA,
            DotTokenKind.LINE_COMMENT to DotColors.COMMENT, DotTokenKind.BLOCK_COMMENT to DotColors.COMMENT, DotTokenKind.HASH_COMMENT to DotColors.COMMENT,
            DotTokenKind.BAD_CHARACTER to DotColors.BAD_CHARACTER,
        )
        assertEquals(expected, expected.keys.associateWith(DotColors::of))
    }

    fun testEveryKeyHasItsNameAndFallsBackToAColourOfTheTheme() {
        val expected: Map<String, TextAttributesKey> = mapOf(
            "DOT_KEYWORD" to DefaultLanguageHighlighterColors.KEYWORD,
            "DOT_IDENTIFIER" to DefaultLanguageHighlighterColors.IDENTIFIER,
            "DOT_NUMBER" to DefaultLanguageHighlighterColors.NUMBER,
            "DOT_STRING" to DefaultLanguageHighlighterColors.STRING,
            "DOT_HTML" to DefaultLanguageHighlighterColors.MARKUP_TAG,
            "DOT_COMMENT" to DefaultLanguageHighlighterColors.LINE_COMMENT,
            "DOT_OPERATOR" to DefaultLanguageHighlighterColors.OPERATION_SIGN,
            "DOT_BRACES" to DefaultLanguageHighlighterColors.BRACES,
            "DOT_BRACKETS" to DefaultLanguageHighlighterColors.BRACKETS,
            "DOT_SEMICOLON" to DefaultLanguageHighlighterColors.SEMICOLON,
            "DOT_COMMA" to DefaultLanguageHighlighterColors.COMMA,
            "DOT_BAD_CHARACTER" to HighlighterColors.BAD_CHARACTER,
        )

        assertEquals(expected, DotColors.ALL.associate { it.externalName to it.fallbackAttributeKey })
    }

    fun testATokenOfAnotherLanguageHasNoKey() {
        assertEquals(0, DotSyntaxHighlighter().getTokenHighlights(DotElementTypes.GRAPH).size)
        assertTrue(DotSyntaxHighlighter().highlightingLexer is DotLexer)
    }
}
