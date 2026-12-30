package com.knowvah.dot.lang.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same facts `packages/language/src/table.test.ts` asserts, read from the file in the jar. */
class DotTableTest {
    private val table = DotTable.shared

    @Test
    fun `says where it comes from and under which licence`() {
        assertEquals(listOf("EPL-2.0", "knowvah/dot-engine"), listOf(table.license, table.source.engineRepo))
        assertTrue(table.source.engineCommit, Regex("[0-9a-f]{40}").matches(table.source.engineCommit))
        assertTrue(table.source.graphvizTag, Regex("\\d+\\.\\d+\\.\\d+").matches(table.source.graphvizTag))
        assertEquals(table.docsLocales.toString(), 23, table.docsLocales.size)
        assertTrue(table.docsLocales.toString(), table.docsLocales.containsAll(listOf("es", "pt-br", "zh-cn")))
    }

    @Test
    fun `has every attribute, shape, engine, style and colour`() {
        assertEquals(listOf(187, 63, 11, 15, 14), listOf(table.attributes.size, table.shapes.size, table.engines.size, table.styles.size, table.arrows.size))
        assertEquals(listOf(679, 147), listOf(table.x11.size, table.svg.size))
        assertEquals(Rgba(240, 248, 255, 255), table.x11["aliceblue"])
        assertEquals(0, table.x11["transparent"]?.alpha)
        assertEquals(listOf(Rgba(0, 128, 0, 255), Rgba(0, 255, 0, 255)), listOf(table.svg["green"], table.x11["green"]))
    }

    @Test
    fun `lists the arrows and the compass points in the order of the file`() {
        assertEquals("box crow curve diamond dot empty icurve inv invempty none normal open tee vee".split(" "), table.arrows)
        assertEquals("n ne e se s sw w nw c _".split(" "), table.compass)
        assertEquals("Damping", table.attributes.first().name)
        assertEquals("aliceblue", table.x11.keys.first())
    }

    @Test
    fun `finds rankdir with the fields the TypeScript test names`() {
        val expected = AttributeInfo(
            name = "rankdir",
            appliesTo = listOf(DotPlace.GRAPH),
            engines = listOf("dot"),
            type = "rankdir",
            values = listOf("TB", "LR", "BT", "RL"),
            default = "TB",
            minimum = null,
            status = "works",
            note = null,
            url = "https://dot-engine.knowvah.com/docs/direction#rankdir",
        )

        assertEquals(expected, table.attribute("rankdir"))
    }

    @Test
    fun `matches the exact name only`() {
        assertNull(table.attribute("Rankdir"))
        assertEquals(listOf("fdp", "sfdp"), table.attribute("K")?.engines)
        assertNull(table.attribute("k"))
        assertNull(table.attribute(""))
    }

    @Test
    fun `reads an attribute for all engines, with its places and its note`() {
        val url = table.attribute("URL")
        assertNull(url?.engines)
        assertEquals(listOf(DotPlace.GRAPH, DotPlace.CLUSTER, DotPlace.NODE, DotPlace.EDGE), url?.appliesTo)
        assertEquals(listOf("Only with mode=KK.", "0.99"), table.attribute("Damping").let { listOf(it?.note, it?.default) })
        assertEquals("0", table.attribute("K")?.minimum)
        assertEquals(22, table.attributes.count { it.type == "bool" && it.values == listOf("true", "false") })
    }

    @Test
    fun `is read once`() {
        assertSame(DotTable.shared, DotTable.shared)
    }
}

/** The cases of `packages/language/src/messages.test.ts`. */
class DotMessagesTest {
    @Test
    fun `replaces every placeholder with the argument of its number`() {
        assertEquals("Unknown attribute \"colour\".", DotMessages.message("unknown-attribute", "colour"))
        assertEquals(
            "\"rankdir\" does not apply to a node. It applies to: graph.",
            DotMessages.message("misplaced-attribute", "rankdir", "a node", "graph"),
        )
        assertEquals("A digraph joins nodes with \"->\", not \"--\".", DotMessages.message("edge-operator.directed"))
        assertEquals("Change to \"width\"", DotMessages.message("fix.replace", "width"))
    }

    @Test
    fun `keeps an argument that looks like a placeholder as it is`() {
        assertEquals("\"{1}\" is not a value of shape.", DotMessages.message("invalid-value", "{1}", "shape"))
    }

    @Test
    fun `fails with the id the file does not have, and with the argument that was not given`() {
        val unknown = assertThrows(IllegalArgumentException::class.java) { DotMessages.message("no-such-id") }
        assertEquals("Unknown message id \"no-such-id\"", unknown.message)
        val missing = assertThrows(IllegalArgumentException::class.java) { DotMessages.message("unknown-attribute") }
        assertEquals("Message \"unknown-attribute\" needs argument 0", missing.message)
    }

    @Test
    fun `has the ids of the shared file, in its order`() {
        assertEquals(
            listOf("edge-operator.directed", "edge-operator.undirected", "unknown-attribute", "misplaced-attribute", "invalid-value", "invalid-color", "fix.replace"),
            DotMessages.ids,
        )
    }
}

/** The place rules of `contracts.md`, as plain functions. */
class DotPlacesTest {
    @Test
    fun `names the five places as the table does`() {
        assertEquals(listOf("graph", "cluster", "subgraph", "node", "edge"), DotPlace.entries.map { it.id })
        assertEquals(DotPlace.CLUSTER, DotPlace.of("cluster"))
        assertThrows(IllegalArgumentException::class.java) { DotPlace.of("port") }
    }

    @Test
    fun `knows a cluster by the start of its name, in any letter case`() {
        assertEquals(listOf(true, true, true, true), listOf("cluster_a", "CLUSTER_A", "Cluster", "cluster 1").map(::isClusterName))
        assertEquals(listOf(false, false, false), listOf("a_cluster", "clust", "").map(::isClusterName))
    }

    @Test
    fun `reads a boolean value as Graphviz does`() {
        assertEquals(List(6) { true }, listOf("true", "YES", "Yes", "1", "007", "12abc").map(::isTrueValue))
        assertEquals(List(8) { false }, listOf(null, "false", "no", "0", "00", "maybe", "", "-1").map(::isTrueValue))
    }

    @Test
    fun `fits an attribute to a place by what it applies to`() {
        fun fits(place: DotPlace, vararg appliesTo: DotPlace) = fitsPlace(place, appliesTo.toList())
        assertTrue(fits(DotPlace.GRAPH, DotPlace.GRAPH))
        assertTrue(!fits(DotPlace.GRAPH, DotPlace.CLUSTER, DotPlace.SUBGRAPH, DotPlace.NODE, DotPlace.EDGE))
        assertTrue(fits(DotPlace.CLUSTER, DotPlace.CLUSTER) && fits(DotPlace.CLUSTER, DotPlace.SUBGRAPH) && !fits(DotPlace.CLUSTER, DotPlace.GRAPH))
        assertTrue(DotPlace.entries.take(3).all { fits(DotPlace.SUBGRAPH, it) } && !fits(DotPlace.SUBGRAPH, DotPlace.NODE, DotPlace.EDGE))
        assertTrue(fits(DotPlace.NODE, DotPlace.EDGE, DotPlace.NODE) && !fits(DotPlace.NODE, DotPlace.EDGE))
        assertTrue(fits(DotPlace.EDGE, DotPlace.EDGE) && !fits(DotPlace.EDGE, DotPlace.NODE, DotPlace.GRAPH))
    }
}
