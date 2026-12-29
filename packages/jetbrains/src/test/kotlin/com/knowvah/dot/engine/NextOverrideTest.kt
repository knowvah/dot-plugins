package com.knowvah.dot.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NextOverrideTest {
    @Test
    fun `remembers a pick that differs from what the file would use anyway`() {
        assertEquals("fdp", nextOverride(base = "neato", picked = "fdp"))
    }

    @Test
    fun `remembers nothing when the pick is what the file would use anyway`() {
        assertNull(nextOverride(base = "neato", picked = "neato"))
    }
}
