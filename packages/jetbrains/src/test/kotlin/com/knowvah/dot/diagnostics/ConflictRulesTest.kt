package com.knowvah.dot.diagnostics

import com.intellij.openapi.util.TextRange
import com.knowvah.dot.engine.engineConflict
import org.junit.Assert.assertEquals
import org.junit.Test

class ConflictRulesTest {
    private fun covered(text: String): String = conflictRange(text, engineConflict(text, "fdp")!!.directive).substring(text)

    @Test
    fun `says which engine the file declares and which one overrides it`() {
        assertEquals(
            "This file declares engine \"neato\", but a remembered selection \"fdp\" is overriding it in the preview. " +
                "Pick \"neato\" with Select Layout Engine, or use the quick fix, to clear the override.",
            conflictMessage("neato", "fdp"),
        )
    }

    @Test
    fun `the fix has VS Code's name`() {
        assertEquals("Clear remembered engine override", ClearEngineOverrideFix.NAME)
    }

    @Test
    fun `covers the directive on the first line`() {
        val text = "// engine: neato\ndigraph { a -> b }"

        assertEquals(TextRange(3, 16), conflictRange(text, engineConflict(text, "fdp")!!.directive))
        assertEquals("engine: neato", covered(text))
    }

    @Test
    fun `covers the directive on a later line`() {
        assertEquals("engine = circo", covered("// a graph\n\n#   engine = circo  \ngraph {}"))
    }

    @Test
    fun `counts a line that ends in a carriage return as VS Code does`() {
        assertEquals("Engine:twopi", covered("// one\r\n// Engine:twopi\r\ngraph {}"))
    }

    @Test
    fun `counts characters outside the basic plane as two units, as the editor does`() {
        assertEquals("engine: neato", covered("// \uD83D\uDE00\n// \uD83D\uDE00 engine: neato\ngraph {}"))
    }
}
