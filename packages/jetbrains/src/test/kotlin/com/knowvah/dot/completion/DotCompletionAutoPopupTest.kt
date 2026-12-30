package com.knowvah.dot.completion

import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.testFramework.fixtures.CompletionAutoPopupTester

/** The list opens by itself after the characters that open it in VS Code. Typing runs off the UI thread here. */
class DotCompletionAutoPopupTest : BasePlatformTestCase() {
    override fun runInDispatchThread(): Boolean = false

    private fun lookupAfterTyping(file: String, text: String, typed: String): List<String>? {
        val tester = CompletionAutoPopupTester(myFixture)
        var shown: List<String>? = null
        tester.runWithAutoPopupEnabled {
            myFixture.configureByText(file, text)
            tester.typeWithPauses(typed)
            shown = tester.lookup?.items?.map { it.lookupString }
        }
        return shown
    }

    fun testTypingAnEqualsSignAfterShapeOpensTheListOfShapes() {
        val shown = lookupAfterTyping("a.dot", "digraph { a [shape<caret>] }", "=")

        assertTrue(shown.toString(), shown.orEmpty().containsAll(listOf("box", "ellipse")))
    }

    fun testTypingAnEdgeOperatorOpensTheListOfNodes() {
        assertEquals(listOf("alpha", "beta"), lookupAfterTyping("a.dot", "digraph { alpha; beta; alpha <caret> }", "->"))
    }

    fun testTypingAColonOpensTheCompassPoints() {
        assertEquals(10, lookupAfterTyping("a.dot", "digraph { a<caret> }", ":").orEmpty().size)
    }

    fun testTypingTheSameInAnotherFileOpensNothing() {
        assertNull(lookupAfterTyping("a.txt", "digraph { a [shape<caret>] }", "="))
    }
}
