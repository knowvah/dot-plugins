package com.knowvah.dot.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EnginesTest {
    @Test
    fun `has the eleven engines, the default first`() {
        assertEquals(11, Engines.BUILTIN.size)
        assertEquals(Engines.DEFAULT, Engines.BUILTIN.first())
        assertEquals("dot", Engines.DEFAULT)
    }

    @Test
    fun `normalizes case and the space around a name`() {
        assertEquals("neato", Engines.normalize("  NeAtO\t"))
        assertEquals("fdp", Engines.normalize("\uFEFFFDP\u00A0"))
    }

    @Test
    fun `keeps a character JavaScript does not count as space`() {
        assertEquals("\u001Cdot", Engines.normalize("\u001Cdot"))
    }

    @Test
    fun `normalizes a name of spaces only to nothing`() {
        assertEquals("", Engines.normalize(" \t "))
    }

    @Test
    fun `knows a built-in engine by its exact name only`() {
        assertTrue(Engines.isBuiltin("nop2"))
        assertFalse(Engines.isBuiltin("Neato"))
        assertFalse(Engines.isBuiltin("bogus"))
    }
}
