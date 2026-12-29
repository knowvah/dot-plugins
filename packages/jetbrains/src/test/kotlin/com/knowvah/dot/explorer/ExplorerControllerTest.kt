package com.knowvah.dot.explorer

import com.knowvah.dot.preview.themeMessage
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ExplorerControllerTest {
    private val host = FakeHost()
    private val page = FakePage()
    private val versions = FileVersions()
    private val controller = ExplorerController(host, versions, page)

    private fun receive(json: String) = controller.handle(message(json))

    private fun bytesAt(version: Int): ByteArray? = versions.answer(mapOf("v" to "$version"))?.bytes

    /** The page listens, and the file has been read. */
    private fun opened(text: String = "digraph { a -> b }", engine: String = "dot") {
        receive("""{"type":"ready"}""")
        host.finishRead(text, engine)
    }

    @Test
    fun `nothing is read or sent before the page listens`() {
        assertTrue(host.reads.isEmpty())
        assertTrue(page.sent.isEmpty())
    }

    @Test
    fun `when the page listens it gets the colours, and the file is read`() {
        receive("""{"type":"ready"}""")

        assertEquals(1, host.reads.size)
        assertEquals(themeMessage(DARK), page.sent.single())
        assertEquals("#bbbbbb", page.sent.single().getAsJsonObject("colors").get("foreground").asString)
    }

    @Test
    fun `the text that was read is kept as a version, and the page is told to open it with the engine`() {
        opened("digraph { a -> b }", "neato")

        assertEquals(listOf(message("""{"type":"open","version":1,"engine":"neato"}""")), page.ofType("open"))
        assertArrayEquals("digraph { a -> b }".toByteArray(), bytesAt(1))
    }

    @Test
    fun `a page that is loaded again gets the text as it is then, and the older version is gone`() {
        opened("graph { a }")
        opened("graph { a; b }", "fdp")

        assertEquals(message("""{"type":"open","version":2,"engine":"fdp"}"""), page.ofType("open").last())
        assertNull(bytesAt(1))
        assertArrayEquals("graph { a; b }".toByteArray(), bytesAt(2))
    }

    @Test
    fun `a read that ends after a newer one was asked for is dropped`() {
        receive("""{"type":"ready"}""")
        receive("""{"type":"ready"}""")
        host.reads[1](Loaded("new".toByteArray(), "dot"))
        host.reads[0](Loaded("old".toByteArray(), "dot"))

        assertEquals(1, page.ofType("open").size)
        assertArrayEquals("new".toByteArray(), bytesAt(1))
    }

    @Test
    fun `a file that cannot be read gives one line, tells the user, and sends no open`() {
        receive("""{"type":"ready"}""")
        host.reads.last()(null)

        assertEquals(listOf(LogLine("a.gv: could not be read", isError = true)), host.lines)
        assertEquals(1, host.couldNotOpen)
        assertTrue(page.ofType("open").isEmpty())
    }

    @Test
    fun `how long the bytes took is logged when the page has them`() {
        opened()
        host.clock += 12.6
        receive("""{"type":"received","byteLength":1300000}""")

        assertEquals(listOf(LogLine("a.gv: sent 1.3 MB in 13 ms")), host.lines)
    }

    @Test
    fun `each report of the page is one line, with the file's name and nothing of its contents`() {
        opened("digraph { secret -> hidden }")
        receive("""{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}""")
        receive("""{"type":"result","result":{"status":"error","line":3,"column":8,"message":"near secret"}}""")
        receive("""{"type":"failed","message":"WebGL context lost"}""")
        receive("""{"type":"violation","directive":"img-src","blocked":"https://example.com/a.png"}""")

        assertEquals(
            listOf(
                LogLine("a.gv: ready, 2 nodes, 1 edges"),
                LogLine("a.gv: error, line 3, column 8", isError = true),
                LogLine("a.gv: WebGL context lost", isError = true),
                LogLine("a.gv: the content policy blocked https://example.com/a.png (img-src)", isError = true),
            ),
            host.lines,
        )
        assertTrue(host.lines.none { "secret" in it.text || "hidden" in it.text })
    }

    @Test
    fun `a received without a size writes no line`() {
        opened()
        receive("""{"type":"received"}""")
        receive("""{"type":"received","byteLength":"many"}""")

        assertTrue(host.lines.isEmpty())
    }

    @Test
    fun `a change of the IDE's colours reaches a page that listens, once`() {
        controller.themeChanged()
        assertTrue(page.sent.isEmpty())
        opened()

        controller.themeChanged()
        host.colors = LIGHT
        controller.themeChanged()
        controller.themeChanged()

        assertEquals(listOf(themeMessage(DARK), themeMessage(LIGHT)), page.ofType("theme"))
        assertEquals(1, page.ofType("open").size)
    }

    @Test
    fun `when the page's process ends the page is loaded again, and opens the file when it listens`() {
        opened()

        controller.crashed()
        host.colors = LIGHT
        controller.themeChanged()

        assertEquals(1, page.reloads)
        assertEquals(1, page.ofType("open").size)
        assertEquals(1, page.ofType("theme").size)

        opened("graph { a }")

        assertEquals(message("""{"type":"open","version":2,"engine":"dot"}"""), page.ofType("open").last())
        assertEquals(themeMessage(LIGHT), page.ofType("theme").last())
    }

    @Test
    fun `after the tab is closed nothing happens any more, and the bytes are let go`() {
        opened()
        receive("""{"type":"ready"}""")
        val lateRead = host.reads.last()
        val sentBefore = page.sent.size

        controller.dispose()
        lateRead(Loaded("late".toByteArray(), "dot"))
        receive("""{"type":"ready"}""")
        receive("""{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}""")
        receive("""{"type":"failed","message":"late"}""")
        controller.themeChanged()
        controller.crashed()

        assertEquals(sentBefore, page.sent.size)
        assertEquals(0, page.reloads)
        assertEquals(2, host.reads.size)
        assertTrue(host.lines.isEmpty())
        assertNull(bytesAt(1))
        assertNull(bytesAt(2))
    }

    @Test
    fun `every open carries the corner the controls were last put in`() {
        host.storedCorner = "top-left"
        opened()

        assertEquals(message("""{"type":"open","version":1,"engine":"dot","controlsCorner":"top-left"}"""), page.ofType("open").single())
    }

    @Test
    fun `where the user puts the controls is kept, if it is a corner`() {
        opened()
        receive("""{"type":"controls-moved","corner":"bottom-left"}""")
        receive("""{"type":"controls-moved","corner":"middle"}""")
        receive("""{"type":"controls-moved","corner":3}""")
        receive("""{"type":"controls-moved"}""")

        assertEquals(listOf("bottom-left"), host.keptCorners)
        opened()
        assertEquals("bottom-left", page.ofType("open").last().get("controlsCorner").asString)
    }

    @Test
    fun `the tab's title gets the engine when a layout starts, and loses it at the next open`() {
        opened(engine = "neato")
        receive("""{"type":"layout","state":"started","engine":"neato"}""")
        receive("""{"type":"layout","state":"done","engine":"neato","ms":1500}""")
        receive("""{"type":"reload"}""")
        host.finishRead()

        assertEquals(listOf("Explore a.gv", "Explore a.gv (neato)", "Explore a.gv"), host.titles)
    }

    @Test
    fun `a layout that ends is one line, and one that starts or is cancelled is none`() {
        opened(engine = "neato")
        receive("""{"type":"layout","state":"started","engine":"neato"}""")
        receive("""{"type":"layout","state":"cancelled","engine":"neato"}""")
        receive("""{"type":"layout","state":"done","engine":"neato","ms":1500}""")
        receive("""{"type":"layout","state":"failed","engine":"neato","problem":"out of time"}""")

        assertEquals(
            listOf(LogLine("a.gv: laid out with neato in 1.5 s"), LogLine("a.gv: the neato layout ended: out of time", isError = true)),
            host.lines,
        )
    }

    @Test
    fun `when the page's process ends during a layout, the next open says the engine ran out of memory`() {
        opened(engine = "neato")
        receive("""{"type":"layout","state":"started","engine":"neato"}""")

        controller.crashed()

        assertEquals(1, page.reloads)
        assertEquals(listOf(LogLine("a.gv: the neato layout ended: out of memory", isError = true)), host.lines)

        opened(engine = "neato")
        assertEquals(
            message("""{"type":"open","version":2,"engine":"neato","layoutProblem":"$OUT_OF_MEMORY_NEATO"}"""),
            page.ofType("open").last(),
        )

        receive("""{"type":"reload"}""")
        host.finishRead(engine = "neato")
        assertEquals(message("""{"type":"open","version":3,"engine":"neato"}"""), page.ofType("open").last())
    }

    @Test
    fun `when the process ends with no layout running, the file is opened again and nothing is said`() {
        opened()
        receive("""{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}""")
        host.lines.clear()

        controller.crashed()
        opened()

        assertTrue(host.lines.isEmpty())
        assertEquals(message("""{"type":"open","version":2,"engine":"dot"}"""), page.ofType("open").last())
    }

    @Test
    fun `a file whose page ends just after each drawing is not opened a third time, and the log says why`() {
        val drawn = """{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}"""
        opened()
        receive(drawn)
        host.clock += 10
        controller.crashed()
        opened()
        receive(drawn)
        host.clock += 10
        host.lines.clear()
        controller.crashed()
        receive("""{"type":"ready"}""")

        assertEquals(2, page.reloads)
        assertEquals(2, page.ofType("open").size)
        assertEquals(listOf(LogLine("a.gv: ${ExplorerController.ENDED_TWICE}", isError = true)), host.lines)
    }

    @Test
    fun `a page that ends long after its file was drawn is loaded and opened again every time`() {
        val drawn = """{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}"""
        repeat(4) {
            opened()
            receive(drawn)
            host.clock += 5_000
            controller.crashed()
        }
        opened()

        assertEquals(4, page.reloads)
        assertEquals(5, page.ofType("open").size)
    }

    @Test
    fun `a file whose opening ends the process twice is not opened a third time, and the log says why`() {
        opened()
        controller.crashed()
        opened()
        controller.crashed()
        receive("""{"type":"ready"}""")

        assertEquals(2, page.reloads)
        assertEquals(2, host.reads.size)
        assertEquals(2, page.ofType("open").size)
        assertEquals(
            listOf(
                LogLine(
                    "a.gv: the explorer's page ended twice while it opened this file or just after, so it is not opened again. " +
                        "Close the tab to try again.",
                    isError = true,
                ),
            ),
            host.lines,
        )
    }

    @Test
    fun `two changes to the file are one changed, until the page loads the file again`() {
        opened()

        controller.fileChanged()
        controller.fileChanged()
        assertEquals(listOf(message("""{"type":"changed"}""")), page.ofType("changed"))

        receive("""{"type":"reload"}""")
        host.finishRead("graph { a; b }")
        assertEquals(message("""{"type":"open","version":2,"engine":"dot"}"""), page.ofType("open").last())
        assertEquals(1, page.ofType("changed").size)

        controller.fileChanged()
        assertEquals(2, page.ofType("changed").size)
    }

    @Test
    fun `a change while the file is being read is reported after the open, because the read may have missed it`() {
        opened()
        receive("""{"type":"reload"}""")

        controller.fileChanged()
        assertTrue(page.ofType("changed").isEmpty())
        host.finishRead()

        assertEquals(listOf("open", "changed"), page.sent.takeLast(2).map { it.get("type").asString })
    }

    @Test
    fun `a change before the page listens is not sent, since the page will get the text as it is then`() {
        controller.fileChanged()
        opened()

        assertTrue(page.ofType("changed").isEmpty())
    }

    @Test
    fun `a new engine lays the file out again if it needed a layout`() {
        opened(engine = "dot")
        receive("""{"type":"layout","state":"started","engine":"dot"}""")
        receive("""{"type":"layout","state":"done","engine":"dot","ms":20}""")

        assertTrue(controller.engineChanged())
        host.finishRead(engine = "fdp")

        assertFalse(controller.keptOwnPositions)
        assertEquals(message("""{"type":"open","version":2,"engine":"fdp"}"""), page.ofType("open").last())
    }

    @Test
    fun `a new engine does nothing to a file with positions of its own, and says so`() {
        opened()
        receive("""{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}""")
        assertFalse(controller.keptOwnPositions)

        assertFalse(controller.engineChanged())

        assertTrue(controller.keptOwnPositions)
        assertEquals(1, host.reads.size)
        assertEquals(1, page.ofType("open").size)
    }

    @Test
    fun `a new engine after one ran out of memory is tried`() {
        opened(engine = "neato")
        receive("""{"type":"layout","state":"started","engine":"neato"}""")
        controller.crashed()
        opened(engine = "neato")
        receive("""{"type":"result","result":{"status":"error"}}""")

        assertTrue(controller.engineChanged())
        host.finishRead(engine = "sfdp")

        assertEquals(message("""{"type":"open","version":3,"engine":"sfdp"}"""), page.ofType("open").last())
    }

    @Test
    fun `a closed tab takes no change of file or engine`() {
        opened(engine = "dot")
        receive("""{"type":"layout","state":"started","engine":"dot"}""")
        val sentBefore = page.sent.size
        controller.dispose()

        controller.fileChanged()
        assertFalse(controller.engineChanged())
        receive("""{"type":"reload"}""")
        receive("""{"type":"controls-moved","corner":"top-left"}""")

        assertEquals(sentBefore, page.sent.size)
        assertEquals(1, host.reads.size)
        assertTrue(host.keptCorners.isEmpty())
    }
}
