package com.knowvah.dot.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EngineDirectiveTest {
    @Test
    fun `finds a directive above a graph, with the columns of its text`() {
        val text = "// engine: neato\ndigraph {}"

        val directive = findEngineDirective(text)

        assertEquals(EngineDirective("neato", line = 0, start = 3, end = 16), directive)
        assertEquals("engine: neato", text.lines()[0].substring(directive!!.start, directive.end))
    }

    @Test
    fun `finds none on a line after the first graph content`() {
        assertNull(findEngineDirective("digraph {}\n// engine: neato"))
    }

    @Test
    fun `names both engines when the remembered one differs from the directive`() {
        val conflict = engineConflict("// engine: neato\ndigraph {}", "fdp")

        assertEquals(EngineConflict(EngineDirective("neato", 0, 3, 16), override = "fdp"), conflict)
    }

    @Test
    fun `has no conflict for an equal remembered engine, or none`() {
        assertNull(engineConflict("// engine: neato\ndigraph {}", "neato"))
        assertNull(engineConflict("// engine: neato\ndigraph {}", null))
    }

    @Test
    fun `has no conflict without a directive`() {
        assertNull(engineConflict("digraph {}", "fdp"))
    }

    @Test
    fun `takes the remembered engine first, then the directive, then the setting`() {
        assertEquals("fdp", resolveEngine("fdp", "neato", "dot"))
        assertEquals("neato", resolveEngine(null, "neato", "dot"))
        assertEquals("sfdp", resolveEngine(null, null, "sfdp"))
    }
}
