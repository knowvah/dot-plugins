package com.knowvah.dot.inspections

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

// The case tables of `packages/language/src/distance.test.ts`, written out by a script.

/** `(a, b, distance)` */
private val DISTANCE_CASES = listOf(
    Triple("", "", 0),
    Triple("color", "color", 0),
    Triple("", "abc", 3),
    Triple("abc", "", 3),
    Triple("colour", "color", 1),
    Triple("colr", "color", 1),
    Triple("lable", "label", 1),
    Triple("widht", "width", 1),
    Triple("widht", "weight", 2),
    Triple("ab", "ba", 1),
    Triple("abcd", "badc", 2),
    Triple("ca", "abc", 3),
    Triple("flaw", "lawn", 2),
    Triple("kitten", "sitting", 3),
    Triple("a", "b", 1),
)

/** `(name, candidates, nearest)` */
private val NEAREST_CASES: List<Triple<String, List<String>, String?>> = listOf(
    Triple("colour", listOf("bgcolor", "color", "label"), "color"),
    Triple("Color", listOf("bgcolor", "color"), "color"),
    Triple("url", listOf("URL", "label"), "URL"),
    Triple("lable", listOf("label", "labelloc"), "label"),
    Triple("widht", listOf("weight", "width"), "width"),
    Triple("ab", listOf("ac", "ad"), "ac"),
    Triple("ab", listOf("xyz", "ad", "ab1", "ac"), "ad"),
    Triple("abc", listOf("abd", "abc"), "abc"),
    Triple("abcdef", listOf("abc", "abcdefghi"), null),
    Triple("kitten", listOf("sitting"), null),
    Triple("anything", emptyList(), null),
)

class DotDistanceTest {
    @Test
    fun `the distance of every case is the one the TypeScript rule gives, in both directions`() {
        for ((a, b, expected) in DISTANCE_CASES) {
            assertEquals("$a to $b", expected, distance(a, b))
            assertEquals("$b to $a", expected, distance(b, a))
        }
    }

    @Test
    fun `the nearest name of every case is the one the TypeScript rule gives`() {
        assertEquals(2, MAX_DISTANCE)
        assertEquals(NEAREST_CASES.map { it.third }, NEAREST_CASES.map { (name, candidates) -> nearest(name, candidates) })
    }

    @Test
    fun `nearest takes another limit`() {
        assertEquals("sitting", nearest("kitten", listOf("sitting"), 3))
        assertNull(nearest("colour", listOf("color"), 0))
    }
}
