package com.knowvah.dot.lang

import com.intellij.codeInsight.highlighting.BraceMatchingUtil
import com.intellij.openapi.actionSystem.IdeActions
import com.intellij.testFramework.fixtures.BasePlatformTestCase

/**
 * The comment toggle, the bracket pairs and the quotes, as `plugin.xml` registers them. The TextMate bundle gave
 * the first two in 1.0.0; these hold them where they were.
 */
class DotEditingTest : BasePlatformTestCase() {
    private fun open(text: String) = myFixture.configureByText("a.dot", text)

    /** Where the bracket at the caret has its partner. */
    private fun partner(text: String): Int {
        open(text)
        return BraceMatchingUtil.getMatchedBraceOffset(myFixture.editor, true, myFixture.file)
    }

    // Comments

    /** With a space after the slashes, as in 1.0.0 and as VS Code's own comment toggle writes it. */
    fun testCommentingALineAddsTwoSlashesAndDoingItAgainTakesThemAway() {
        open("a -> b<caret>")

        myFixture.performEditorAction(IdeActions.ACTION_COMMENT_LINE)
        assertEquals("// a -> b", myFixture.editor.document.text)

        myFixture.performEditorAction(IdeActions.ACTION_COMMENT_LINE)
        assertEquals("a -> b", myFixture.editor.document.text)
    }

    fun testALineCommentedWithoutASpaceIsUncommentedToo() {
        open("digraph {\n  //a -> b<caret>\n}")

        myFixture.performEditorAction(IdeActions.ACTION_COMMENT_LINE)

        assertEquals("digraph {\n  a -> b\n}", myFixture.editor.document.text)
    }

    fun testCommentingASelectionAsABlockWrapsItAndDoingItAgainUnwrapsIt() {
        open("digraph { <selection>a -> b</selection> }")

        myFixture.performEditorAction(IdeActions.ACTION_COMMENT_BLOCK)
        assertEquals("digraph { /*a -> b*/ }", myFixture.editor.document.text)

        myFixture.performEditorAction(IdeActions.ACTION_COMMENT_BLOCK)
        assertEquals("digraph { a -> b }", myFixture.editor.document.text)
    }

    fun testTheCommenterSaysHowDotWritesComments() {
        val commenter = DotCommenter()

        assertEquals(listOf("// ", "/*", "*/"), listOf(commenter.lineCommentPrefix, commenter.blockCommentPrefix, commenter.blockCommentSuffix))
        assertEquals(listOf(null, null), listOf(commenter.commentedBlockCommentPrefix, commenter.commentedBlockCommentSuffix))
    }

    // Brackets

    fun testTheBraceAtTheCaretHasItsPartner() {
        val text = "digraph { a [b=c] { d } }"

        assertEquals(text.lastIndexOf('}'), partner("digraph <caret>{ a [b=c] { d } }"))
        assertEquals(text.indexOf('}'), partner("digraph { a [b=c] <caret>{ d } }"))
        assertEquals(text.indexOf(']'), partner("digraph { a <caret>[b=c] { d } }"))
    }

    /** Braces are structural: a list that was never closed does not come between them. */
    fun testABraceFindsItsPartnerPastAnUnclosedBracket() {
        assertEquals("digraph { a [b=c }".lastIndexOf('}'), partner("digraph <caret>{ a [b=c }"))
    }

    fun testTypingAnOpeningBraceAddsTheClosingOne() {
        open("digraph <caret>")

        myFixture.type("{")

        myFixture.checkResult("digraph {<caret>}")
    }

    fun testTypingAnOpeningBracketAddsTheClosingOne() {
        open("digraph { a <caret> }")

        myFixture.type("[")

        myFixture.checkResult("digraph { a [<caret>] }")
    }

    fun testTypingTheClosingBracketOverTheOneThatWasAddedKeepsOne() {
        open("digraph { a <caret> }")

        myFixture.type("[]")

        myFixture.checkResult("digraph { a []<caret> }")
    }

    fun testTheMatcherPairsBracesAsStructureAndBrackets() {
        val pairs = DotBraceMatcher().pairs.map { Triple(it.leftBraceType.toString(), it.rightBraceType.toString(), it.isStructural) }

        assertEquals(listOf(Triple("leftBrace", "rightBrace", true), Triple("leftBracket", "rightBracket", false)), pairs)
        assertTrue(DotBraceMatcher().isPairedBracesAllowedBeforeType(DotTokenTypes.of(DotTokenKind.LEFT_BRACE), null))
        assertEquals(7, DotBraceMatcher().getCodeConstructStart(open("graph {}"), 7))
    }

    // Quotes

    fun testTypingAQuoteAtAnEmptyPlaceAddsTheClosingOne() {
        open("digraph { a [label=<caret>] }")

        myFixture.type("\"")

        myFixture.checkResult("digraph { a [label=\"<caret>\"] }")
    }

    /** A DOT string may span lines, so the quote typed here runs to the next quote, lines below. It still gets its partner. */
    fun testTypingAQuoteAboveOtherStringsAddsTheClosingOne() {
        open("digraph {\n  a [label=<caret>]\n  b [label=\"x\"]\n  c [label=\"y\"]\n}")

        myFixture.type("\"")

        myFixture.checkResult("digraph {\n  a [label=\"<caret>\"]\n  b [label=\"x\"]\n  c [label=\"y\"]\n}")
    }

    fun testTypingAQuoteBeforeTheClosingOneTypesOverIt() {
        open("digraph { a [label=\"x<caret>\"] }")

        myFixture.type("\"")

        myFixture.checkResult("digraph { a [label=\"x\"<caret>] }")
    }

    fun testTypingAQuoteInsideAStringAddsOne() {
        open("digraph { a [label=\"x<caret>y\"] }")

        myFixture.type("\"")

        myFixture.checkResult("digraph { a [label=\"x\"<caret>y\"] }")
    }

    fun testAStringLooksUnclosedWhenItsQuoteIsMissingOrItSpansALineBreak() {
        assertEquals(listOf(true, true, true, false, false), listOf("\"abc", "\"]\n b [label=\"", "\"a\\\"", "\"abc\"", "\"a\\\"b\"").map(::looksUnclosed))
    }
}
