package com.knowvah.dot.preview

import org.junit.Assert.assertEquals
import org.junit.Test
import java.awt.Color

class PreviewThemeTest {
    @Test
    fun `writes an opaque colour as six hex digits`() {
        assertEquals("#2b2b2b", cssColor(Color(0x2b, 0x2b, 0x2b)))
        assertEquals("#00ff0a", cssColor(Color(0, 255, 10)))
    }

    @Test
    fun `writes a see-through colour with its alpha`() {
        assertEquals("rgba(229, 83, 75, 0.102)", cssColor(Color(229, 83, 75, 26)))
        assertEquals("rgba(0, 0, 0, 0)", cssColor(Color(0, 0, 0, 0)))
    }

    @Test
    fun `quotes a font name and falls back to any monospace font`() {
        assertEquals("\"JetBrains Mono\", monospace", cssFontFamily("JetBrains Mono"))
    }

    @Test
    fun `a font name cannot break out of its quotes`() {
        assertEquals("\"My \\\"Font\\\" \\\\ x\", monospace", cssFontFamily("My \"Font\" \\ x"))
        assertEquals("\"a b\", monospace", cssFontFamily("a\nb"))
    }

    @Test
    fun `makes the theme message from the colours`() {
        val colors = ThemeColors(
            foreground = Color(0xbb, 0xbb, 0xbb),
            background = Color(0x2b, 0x2b, 0x2b),
            error = Color(255, 85, 85),
            errorBackground = Color(255, 85, 85, 51),
            errorBorder = Color(0xaa, 0x33, 0x33),
            fontFamily = "Menlo",
        )

        assertEquals(
            """{"type":"theme","colors":{"foreground":"#bbbbbb","background":"#2b2b2b","error":"#ff5555",""" +
                """"errorBackground":"rgba(255, 85, 85, 0.2)","errorBorder":"#aa3333","fontFamily":"\"Menlo\", monospace"}}""",
            themeMessage(colors).toString(),
        )
    }
}
