package com.knowvah.dot.lang

import com.intellij.openapi.actionSystem.IdeActions
import com.intellij.openapi.editor.ex.EditorEx
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import org.jetbrains.plugins.textmate.TextMateFileType

/**
 * The real grammar in a real IDE: the bundle the build generated, loaded through this plugin's own provider as
 * `plugin.xml` registers it.
 */
class DotHighlightingTest : BasePlatformTestCase() {
    /** Each token's text with what the grammar calls it. */
    private fun tokens(text: String): List<Pair<String, String>> {
        myFixture.configureByText("a.dot", text)
        val iterator = (myFixture.editor as EditorEx).highlighter.createIterator(0)
        val found = mutableListOf<Pair<String, String>>()
        while (!iterator.atEnd()) {
            found += text.substring(iterator.start, iterator.end) to iterator.tokenType.toString()
            iterator.advance()
        }
        return found
    }

    private fun scopeOf(tokens: List<Pair<String, String>>, text: String): String =
        tokens.firstOrNull { it.first == text }?.second ?: "no token '$text' in $tokens"

    fun testDotAndGvFilesGetTheTextMateFileType() {
        assertEquals(TextMateFileType.INSTANCE, myFixture.configureByText("a.dot", "graph {}").virtualFile.fileType)
        assertEquals(TextMateFileType.INSTANCE, myFixture.configureByText("b.gv", "graph {}").virtualFile.fileType)
    }

    fun testKeywordsStringsAndCommentsAreTold() {
        val tokens = tokens("// note\ndigraph G { a -> b [label=\"x\"] }")

        assertTrue(scopeOf(tokens, "// note"), scopeOf(tokens, "// note").contains("comment.line.double-slash.dot"))
        assertTrue(scopeOf(tokens, "digraph"), scopeOf(tokens, "digraph").contains("keyword.control.dot"))
        assertTrue(scopeOf(tokens, "->"), scopeOf(tokens, "->").contains("keyword.operator.edge.dot"))
        assertTrue(tokens.toString(), tokens.any { it.second.contains("string.quoted.double.dot") })
    }

    /** With a space after the slashes, as VS Code's own comment toggle writes it. */
    fun testCommentingALineAddsTwoSlashesAndDoingItAgainTakesThemAway() {
        myFixture.configureByText("a.dot", "a -> b<caret>")

        myFixture.performEditorAction(IdeActions.ACTION_COMMENT_LINE)
        assertEquals("// a -> b", myFixture.editor.document.text)

        myFixture.performEditorAction(IdeActions.ACTION_COMMENT_LINE)
        assertEquals("a -> b", myFixture.editor.document.text)
    }

    fun testTypingAnOpeningBraceAddsTheClosingOne() {
        myFixture.configureByText("a.dot", "digraph <caret>")

        myFixture.type("{")

        myFixture.checkResult("digraph {<caret>}")
    }
}
