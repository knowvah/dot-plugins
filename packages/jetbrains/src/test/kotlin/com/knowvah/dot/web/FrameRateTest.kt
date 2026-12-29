package com.knowvah.dot.web

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FrameRateTest {
    @Test
    fun `a browser left at Chromium's 30 is asked for what 2026_3 gives by itself`() {
        assertEquals(120, frameRateToAsk(configured = 0, current = 30))
        assertEquals(120, frameRateToAsk(configured = 0, current = 60))
    }

    @Test
    fun `a browser that already draws that often is left alone`() {
        assertNull(frameRateToAsk(configured = 0, current = 120))
        assertNull(frameRateToAsk(configured = 0, current = 144))
        assertNull(frameRateToAsk(configured = 120, current = 120))
    }

    @Test
    fun `a rate set in the IDE that the IDE did not apply is applied`() {
        assertEquals(60, frameRateToAsk(configured = 60, current = 30))
    }

    @Test
    fun `a rate set in the IDE wins over the plugin's own`() {
        assertEquals(60, frameRateToAsk(configured = 60, current = 120))
        assertNull(frameRateToAsk(configured = 60, current = 60))
    }

    @Test
    fun `a setting below one counts as no setting`() {
        assertEquals(120, frameRateToAsk(configured = -1, current = 30))
    }
}
