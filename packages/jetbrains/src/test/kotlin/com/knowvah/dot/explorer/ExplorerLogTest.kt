package com.knowvah.dot.explorer

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ExplorerLogTest {
    private fun message(json: String): JsonObject = JsonParser.parseString(json).asJsonObject

    private fun result(json: String): LogLine = describeResult("a.gv", message("""{"type":"result","result":$json}"""))

    private fun layout(json: String): LogLine? = describeLayout("a.gv", message(json))

    @Test
    fun `how much was sent, in megabytes with one decimal, and how long it took in whole milliseconds`() {
        assertEquals(LogLine("a.gv: sent 1.3 MB in 13 ms"), describeReceived("a.gv", 1_300_000, 12.6))
        assertEquals(LogLine("a.gv: sent 0.0 MB in 0 ms"), describeReceived("a.gv", 191, 0.2))
        assertEquals(LogLine("world.gv: sent 82.5 MB in 1204 ms"), describeReceived("world.gv", 82_467_112, 1204.4))
    }

    @Test
    fun `sizes are rounded as VS Code rounds them`() {
        // `(byteLength / 1e6).toFixed(1)` and `ms.toFixed(0)` in `explorer-panel.ts`.
        assertEquals(LogLine("a.gv: sent 0.3 MB in 3 ms"), describeReceived("a.gv", 250_000, 2.5))
        // 0.95 is a little under 0.95 as a binary number, and JavaScript rounds what the number really is.
        assertEquals(LogLine("a.gv: sent 0.9 MB in 1 ms"), describeReceived("a.gv", 950_000, 0.5))
        assertEquals(LogLine("a.gv: sent 0.5 MB in 100 ms"), describeReceived("a.gv", 549_999, 99.5))
    }

    @Test
    fun `a ready result gives the counts`() {
        assertEquals(LogLine("a.gv: ready, 1200 nodes, 3400 edges"), result("""{"status":"ready","nodes":1200,"edges":3400}"""))
    }

    @Test
    fun `a file without positions says how many nodes have one`() {
        assertEquals(
            LogLine("a.gv: needs a layout, 2 of 9 nodes have positions"),
            result("""{"status":"needs-layout","nodes":9,"positioned":2}"""),
        )
    }

    @Test
    fun `an error gives its place, and is an error line`() {
        assertEquals(LogLine("a.gv: error, line 4, column 7", isError = true), result("""{"status":"error","line":4,"column":7}"""))
    }

    @Test
    fun `an error without a place points at the panel`() {
        assertEquals(LogLine("a.gv: error, see the panel", isError = true), result("""{"status":"error"}"""))
    }

    @Test
    fun `an error never carries text from the page`() {
        val line = result("""{"status":"error","message":"syntax error near secret","line":"secret"}""")

        assertEquals(LogLine("a.gv: error, see the panel", isError = true), line)
    }

    @Test
    fun `a cancelled open says so`() {
        assertEquals(LogLine("a.gv: cancelled"), result("""{"status":"cancelled"}"""))
    }

    @Test
    fun `a result that is not one of the four is an error line without its text`() {
        val unknown = LogLine("a.gv: sent a result that was not understood", isError = true)

        assertEquals(unknown, result("""{"status":"digraph { secret }"}"""))
        assertEquals(unknown, result("""{"nodes":3}"""))
        assertEquals(unknown, result("""{"status":"ready","nodes":"three","edges":2}"""))
        assertEquals(unknown, result("""{"status":"needs-layout","nodes":3}"""))
        assertEquals(unknown, describeResult("a.gv", message("""{"type":"result"}""")))
        assertEquals(unknown, describeResult("a.gv", message("""{"type":"result","result":"ready"}""")))
    }

    @Test
    fun `a finished layout names its engine and its time in seconds with one decimal`() {
        assertEquals(LogLine("a.gv: laid out with neato in 2.3 s"), layout("""{"type":"layout","state":"done","engine":"neato","ms":2346}"""))
        assertEquals(LogLine("a.gv: laid out with sfdp in 3600.0 s"), layout("""{"type":"layout","state":"done","engine":"sfdp","ms":3600000}"""))
        assertEquals(LogLine("a.gv: laid out with dot in 0.0 s"), layout("""{"type":"layout","state":"done","engine":"dot","ms":4}"""))
        // As JavaScript's `toFixed`: 1.45 is a little under, 1.35 a little over.
        assertEquals(LogLine("a.gv: laid out with dot in 1.4 s"), layout("""{"type":"layout","state":"done","engine":"dot","ms":1450}"""))
        assertEquals(LogLine("a.gv: laid out with dot in 1.4 s"), layout("""{"type":"layout","state":"done","engine":"dot","ms":1350}"""))
    }

    @Test
    fun `a layout that ended names the engine and the kind of problem, as an error line`() {
        for (problem in listOf("out of time", "stopped unexpectedly", "failed")) {
            assertEquals(
                LogLine("a.gv: the fdp layout ended: $problem", isError = true),
                layout("""{"type":"layout","state":"failed","engine":"fdp","problem":"$problem"}"""),
            )
        }
    }

    @Test
    fun `a problem that is not one of the three reads as failed`() {
        val failed = LogLine("a.gv: the fdp layout ended: failed", isError = true)

        assertEquals(failed, layout("""{"type":"layout","state":"failed","engine":"fdp","problem":"digraph { secret }"}"""))
        assertEquals(failed, layout("""{"type":"layout","state":"failed","engine":"fdp"}"""))
    }

    @Test
    fun `a start and a cancel write no line`() {
        // VS Code writes none for these either: a cancel shows as the result `cancelled`.
        assertNull(layout("""{"type":"layout","state":"started","engine":"dot"}"""))
        assertNull(layout("""{"type":"layout","state":"cancelled","engine":"dot"}"""))
        assertNull(layout("""{"type":"layout","state":"paused","engine":"dot"}"""))
        assertNull(layout("""{"type":"layout","engine":"dot"}"""))
    }

    @Test
    fun `an engine name that is no engine is not written out`() {
        assertEquals(
            LogLine("a.gv: laid out with an unknown engine in 1.0 s"),
            layout("""{"type":"layout","state":"done","engine":"digraph { secret }","ms":1000}"""),
        )
        assertEquals(
            LogLine("a.gv: the layout ended: failed", isError = true),
            layout("""{"type":"layout","state":"failed","problem":"failed"}"""),
        )
    }

    @Test
    fun `a finished layout without its time says only that it finished`() {
        assertEquals(LogLine("a.gv: laid out with dot"), layout("""{"type":"layout","state":"done","engine":"dot"}"""))
    }

    @Test
    fun `a blocked request names what and by which rule, as an error line`() {
        assertEquals(
            LogLine("a.gv: the content policy blocked https://example.com/x.js (script-src-elem)", isError = true),
            describeViolation("a.gv", message("""{"type":"violation","directive":"script-src-elem","blocked":"https://example.com/x.js"}""")),
        )
    }

    @Test
    fun `a blocked request is cut short and kept on one line`() {
        val long = "data:text/plain," + "x".repeat(500)
        val line = describeViolation("a.gv", message("""{"type":"violation","directive":"img-src\nsecond line","blocked":"$long"}"""))

        assertEquals("a.gv: the content policy blocked ${long.take(200)}... (img-src second line)", line.text)
    }

    @Test
    fun `a violation without its fields still gives a line`() {
        assertEquals(
            LogLine("a.gv: the content policy blocked something (an unknown rule)", isError = true),
            describeViolation("a.gv", message("""{"type":"violation","directive":7}""")),
        )
    }

    @Test
    fun `a failure after opening gives the page's sentence, cut short and on one line`() {
        assertEquals(
            LogLine("a.gv: WebGL context lost", isError = true),
            describeFailed("a.gv", message("""{"type":"failed","message":"WebGL context lost"}""")),
        )
        assertEquals(
            LogLine("a.gv: ${"y".repeat(200)}...", isError = true),
            describeFailed("a.gv", message("""{"type":"failed","message":"${"y".repeat(300)}"}""")),
        )
        assertEquals(
            LogLine("a.gv: one two", isError = true),
            describeFailed("a.gv", message("""{"type":"failed","message":"one\r\ntwo"}""")),
        )
        assertEquals(LogLine("a.gv: failed", isError = true), describeFailed("a.gv", message("""{"type":"failed"}""")))
    }
}
