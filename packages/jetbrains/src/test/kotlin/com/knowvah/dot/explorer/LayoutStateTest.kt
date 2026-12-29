package com.knowvah.dot.explorer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LayoutStateTest {
    private var clock = 1_000.0
    private val state = LayoutState("a.gv") { clock }

    private fun layout(layoutState: String, engine: String = "neato") =
        state.layout(message("""{"type":"layout","state":"$layoutState","engine":"$engine"}"""))

    private fun result(status: String) = state.result(message("""{"type":"result","result":{"status":"$status"}}"""))

    @Test
    fun `the title is the file's name until an engine places the nodes`() {
        assertEquals("Explore a.gv", state.title)
        state.opened("neato")
        assertEquals("Explore a.gv", state.title)

        layout("started")

        assertEquals("Explore a.gv (neato)", state.title)
    }

    @Test
    fun `the engine stays in the title when its layout ends, however it ends`() {
        for (end in listOf("done", "failed", "cancelled")) {
            state.opened("neato")
            layout("started")
            layout(end)
            assertEquals(end, "Explore a.gv (neato)", state.title)
        }
    }

    @Test
    fun `the next open takes the engine out of the title again`() {
        state.opened("neato")
        layout("started")
        layout("done")

        state.opened("fdp")

        assertEquals("Explore a.gv", state.title)
    }

    @Test
    fun `a name that is no engine never reaches the title`() {
        state.opened("dot")
        layout("started", engine = "</title>")

        assertEquals("Explore a.gv", state.title)
        assertTrue(state.wasNeeded)
    }

    @Test
    fun `a file needed a layout once one started for it, until the next open`() {
        assertFalse(state.wasNeeded)
        state.opened("neato")
        assertFalse(state.wasNeeded)

        layout("started")
        assertTrue(state.wasNeeded)
        layout("done")
        result("ready")
        assertTrue(state.wasNeeded)

        state.opened("neato")
        assertFalse(state.wasNeeded)
    }

    @Test
    fun `a file with positions of its own needed none`() {
        state.opened("neato")
        result("ready")

        assertFalse(state.wasNeeded)
    }

    @Test
    fun `a file that is reported as needing a layout needed one`() {
        state.opened("neato")
        result("needs-layout")

        assertTrue(state.wasNeeded)
    }

    @Test
    fun `when the page's process ends during a layout, the next open of that engine says it ran out of memory, once`() {
        state.opened("neato")
        layout("started")

        assertEquals("neato", state.processEnded())

        assertEquals(OUT_OF_MEMORY_NEATO, state.opened("neato"))
        assertTrue("the file still needs a layout, so another engine is tried when one is picked", state.wasNeeded)
        assertNull(state.opened("neato"))
    }

    @Test
    fun `an open with another engine is not held up by the one that ran out of memory`() {
        state.opened("neato")
        layout("started")
        state.processEnded()

        assertNull(state.opened("fdp"))
        assertFalse(state.wasNeeded)
        assertNull(state.opened("neato"))
    }

    @Test
    fun `when the process ends with no layout running, nothing is said`() {
        assertNull(state.processEnded())
        state.opened("neato")
        layout("started")
        layout("done")
        result("ready")

        assertNull(state.processEnded())
        assertNull(state.opened("neato"))
    }

    @Test
    fun `a layout that ended is not running`() {
        for (end in listOf("failed", "cancelled")) {
            state.opened("neato")
            layout("started")
            layout(end)
            assertNull(end, state.processEnded())
            assertNull(end, state.opened("neato"))
        }
    }

    @Test
    fun `a file whose opening ends the process twice in a row is not opened a third time`() {
        state.opened("dot")
        assertNull(state.processEnded())
        assertTrue(state.mayOpen)

        state.opened("dot")
        assertNull(state.processEnded())

        assertFalse(state.mayOpen)
    }

    @Test
    fun `a file that opened and stayed open in between is opened again`() {
        state.opened("dot")
        state.processEnded()
        state.opened("dot")
        result("ready")
        clock += 5_000
        state.processEnded()
        assertTrue(state.mayOpen)

        state.opened("dot")
        state.processEnded()
        assertTrue(state.mayOpen)
    }

    @Test
    fun `a file whose page ends just after the file is drawn, twice in a row, is not opened a third time`() {
        state.opened("dot")
        result("ready")
        clock += 10
        assertNull(state.processEnded())
        assertTrue(state.mayOpen)

        state.opened("dot")
        result("ready")
        clock += 4_999
        assertNull(state.processEnded())

        assertFalse("drawing it ends the process each time: a third try would do the same, and the one after", state.mayOpen)
    }

    @Test
    fun `an end while opening and an end just after drawing count together`() {
        state.opened("dot")
        state.processEnded()
        state.opened("dot")
        result("ready")
        state.processEnded()

        assertFalse(state.mayOpen)
    }

    @Test
    fun `a file that has stayed open since is given its two tries again when it is opened anew`() {
        state.opened("dot")
        state.processEnded()
        state.opened("dot")
        result("ready")
        clock += 60_000

        state.opened("dot")
        state.processEnded()

        assertTrue(state.mayOpen)
    }

    @Test
    fun `a process that ends while the page loads again does not count against the file`() {
        state.opened("dot")
        state.processEnded()
        state.processEnded()
        state.processEnded()

        assertTrue(state.mayOpen)
    }

    @Test
    fun `a layout that ran out of memory does not count against opening the file`() {
        repeat(3) {
            state.opened("neato")
            layout("started")
            state.processEnded()
        }

        assertTrue(state.mayOpen)
    }
}
