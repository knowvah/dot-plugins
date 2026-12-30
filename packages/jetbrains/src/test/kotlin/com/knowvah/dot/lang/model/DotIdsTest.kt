package com.knowvah.dot.lang.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

// The two tables are those of `packages/language/src/ids.test.ts`, written out by a script: `raw to text`, and
// `name to written`.

private val ID_TEXT_CASES = listOf(
    "a" to "a",
    "A_1" to "A_1",
    "größe" to "größe",
    "1.5" to "1.5",
    "-.5" to "-.5",
    "\"a\"" to "a",
    "\"\"" to "",
    "\"a b\"" to "a b",
    "\"say \\\"hi\\\"\"" to "say \"hi\"",
    "\"back\\\\\"" to "back\\\\",
    "\"tab\\t \\N \\l\"" to "tab\\t \\N \\l",
    "\"one\\\ntwo\"" to "onetwo",
    "\"one\ntwo\"" to "one\ntwo",
    "\"one\\\r\ntwo\"" to "one\\\r\ntwo",
    "\"a\" + \"b\"" to "ab",
    "\"a\"+\"b\"+\"c\"" to "abc",
    "\"a\" /* joined */ +\n  \"b\"" to "ab",
    "\"a\" + <b>" to "ab",
    "<b> + \"a\"" to "ba",
    "<<i>x</i>> + <y>" to "<i>x</i>y",
    "<b>" to "<b>",
    "<<b>bold</b>>" to "<<b>bold</b>>",
    "\"abc" to "abc",
    "\"abc\\\"" to "abc\"",
    "\"" to "",
    "<a<b>" to "<a<b>",
    "\"a\" + <b<c>" to "ab<c>",
    "\"a\" + \"b" to "ab",
)

private val QUOTE_CASES = listOf(
    "ab" to "ab",
    "ab cd" to "\"ab cd\"",
    "node" to "\"node\"",
    "Node" to "\"Node\"",
    "EDGE" to "\"EDGE\"",
    "graph" to "\"graph\"",
    "digraph" to "\"digraph\"",
    "subgraph" to "\"subgraph\"",
    "strict" to "\"strict\"",
    "nodes" to "nodes",
    "1.5" to "1.5",
    "-1" to "-1",
    ".5" to ".5",
    "1." to "1.",
    "1e5" to "\"1e5\"",
    "1.2.3" to "\"1.2.3\"",
    "9lives" to "\"9lives\"",
    "-" to "\"-\"",
    "a\"b" to "\"a\\\"b\"",
    "\"" to "\"\\\"\"",
    "" to "\"\"",
    "_x" to "_x",
    "größe" to "größe",
    "日本語" to "日本語",
    "a-b" to "\"a-b\"",
    "a.b" to "\"a.b\"",
    "a:b" to "\"a:b\"",
    "a\nb" to "\"a\nb\"",
    "<b>" to "\"<b>\"",
    "a#b" to "\"a#b\"",
    "\uFEFF" to "\"\uFEFF\"",
)

class DotIdsTest {
    @Test
    fun `reads the text an id stands for`() {
        assertEquals(ID_TEXT_CASES.map { it.second }, ID_TEXT_CASES.map { DotIds.idText(it.first) })
        assertEquals(28, ID_TEXT_CASES.size)
    }

    @Test
    fun `tells the id that is one HTML string`() {
        assertEquals(listOf(true, true, true, true), listOf("<b>", "<<b>bold</b>>", "<a<b>", "<>").map(DotIds::isHtmlId))
        assertEquals(List(6) { false }, listOf("a", "\"<b>\"", "\"a\" + <b>", "<b> + \"a\"", "<a> + <b>", "1").map(DotIds::isHtmlId))
    }

    @Test
    fun `writes a name as DOT needs it`() {
        assertEquals(QUOTE_CASES.map { it.second }, QUOTE_CASES.map { DotIds.quoteIfNeeded(it.first) })
        assertEquals(31, QUOTE_CASES.size)
    }

    @Test
    fun `writes a name so that it reads back as the same name`() {
        assertEquals(QUOTE_CASES.map { it.first }, QUOTE_CASES.map { DotIds.idText(it.second) })
        assertEquals(List(QUOTE_CASES.size) { false }, QUOTE_CASES.map { DotIds.isHtmlId(it.second) })
    }

    @Test
    fun `cannot write a name with a backslash in front of a quote or at the end`() {
        assertNotEquals("a\\", DotIds.idText(DotIds.quoteIfNeeded("a\\")))
        assertNotEquals("a\\\"b", DotIds.idText(DotIds.quoteIfNeeded("a\\\"b")))
    }
}
