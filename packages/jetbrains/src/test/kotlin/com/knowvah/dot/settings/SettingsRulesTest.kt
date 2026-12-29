package com.knowvah.dot.settings

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SettingsRulesTest {
    @Test
    fun `keeps a known engine, whatever its case`() {
        assertEquals("neato", validEngine(" NeAtO "))
    }

    @Test
    fun `reads an unknown engine as dot`() {
        assertEquals("dot", validEngine("bogus"))
        assertEquals("dot", validEngine(""))
    }

    @Test
    fun `turns seconds into milliseconds, fractions included`() {
        assertEquals(60_000L, timeoutMs(60.0))
        assertEquals(1_500L, timeoutMs(1.5))
    }

    @Test
    fun `gives a render at least one second`() {
        assertEquals(1_000L, timeoutMs(0.0))
        assertEquals(1_000L, timeoutMs(-5.0))
        assertEquals(1_000L, timeoutMs(0.999))
    }

    @Test
    fun `reads a stored value that is no number as the default`() {
        assertEquals(60_000L, timeoutMs(Double.NaN))
    }

    @Test
    fun `parses a timeout of one second or more`() {
        assertEquals(1.0, parseTimeoutSeconds("1")!!, 0.0)
        assertEquals(90.0, parseTimeoutSeconds(" 90 ")!!, 0.0)
        assertEquals(2.5, parseTimeoutSeconds("2.5")!!, 0.0)
    }

    @Test
    fun `refuses a timeout that is below one second or no plain number`() {
        assertNull(parseTimeoutSeconds("0.5"))
        assertNull(parseTimeoutSeconds("0"))
        assertNull(parseTimeoutSeconds("-3"))
        assertNull(parseTimeoutSeconds("abc"))
        assertNull(parseTimeoutSeconds(""))
        assertNull(parseTimeoutSeconds("NaN"))
        assertNull(parseTimeoutSeconds("Infinity"))
    }

    @Test
    fun `shows whole seconds without a fraction`() {
        assertEquals("60", formatSeconds(60.0))
        assertEquals("1.5", formatSeconds(1.5))
    }
}
