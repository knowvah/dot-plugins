package com.knowvah.dot.lang.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// The case tables of `packages/language/src/color-forms.test.ts`, written out by a script.

/** `text to form` */
private val FORM_CASES: List<Pair<String, String?>> = listOf(
    "crimson" to "name",
    "Crimson" to "name",
    "GRAY50" to "name",
    "blue3" to "name",
    "transparent" to "name",
    "none" to "name",
    "invis" to "name",
    "#2e8b57" to "hex",
    "#FF8C00" to "hex",
    "#ff8c0080" to "hex",
    "#f80" to "hex",
    "0.6 0.9 0.8" to "hsv",
    "0.3,0.4,1" to "hsv",
    ".6, .5, .3" to "hsv",
    "0.6\t0.9\n0.8" to "hsv",
    "1 1 1 0.5" to "hsv",
    "1. 0 1e-1" to "hsv",
    "/svg/purple" to "scheme",
    "/x11/purple" to "scheme",
    "//3" to "scheme",
    "/blues9/3" to "scheme",
    "/" to "scheme",
    "notacolor" to null,
    "light blue" to null,
    "constructor" to null,
    "#12" to null,
    "#12345" to null,
    "#1234567" to null,
    "#ff8c00800" to null,
    "#gg0000" to null,
    "#" to null,
    "0.5 0.5" to null,
    "0.5 0.5 0.5 0.5 0.5" to null,
    "0.5 0.5 x" to null,
    "-0.5 0.5 0.5" to null,
    "3" to null,
    "" to null,
)

/** `value to the items as "text@start-end"` */
private val ITEM_CASES: List<Pair<String, List<String>>> = listOf(
    "red" to listOf("red@0-3"),
    "red:blue" to listOf("red@0-3", "blue@4-8"),
    "red;0.3:blue" to listOf("red@0-3", "blue@8-12"),
    "red:blue;0.5" to listOf("red@0-3", "blue@4-8"),
    " red : blue " to listOf("red@1-4", "blue@7-11"),
    "red:" to listOf("red@0-3"),
    ":red::blue" to listOf("red@1-4", "blue@6-10"),
    "0.6 0.9 0.8:#ff0000" to listOf("0.6 0.9 0.8@0-11", "#ff0000@12-19"),
    "/svg/red:/x11/blue" to listOf("/svg/red@0-8", "/x11/blue@9-18"),
    ";0.5" to emptyList(),
    "" to emptyList(),
    " : " to emptyList(),
)

class DotColorFormsTest {
    @Test
    fun `every text has the form the TypeScript rule gives`() {
        assertEquals(FORM_CASES.toMap(), FORM_CASES.associate { (text) -> text to colorForm(text)?.name?.lowercase() })
    }

    @Test
    fun `a long run of digits is read quickly`() {
        val started = System.nanoTime()

        assertNull(colorForm("1".repeat(200_000)))

        assertTrue(System.nanoTime() - started < 1_000_000_000)
    }

    @Test
    fun `every value splits into the items the TypeScript rule gives`() {
        for ((value, items) in ITEM_CASES) {
            val found = colorItems(value)
            assertEquals(value, items, found.map { "${it.text}@${it.start}-${it.end}" })
            for (item in found) assertEquals(item.text, value.substring(item.start, item.end))
        }
    }
}
