package com.knowvah.dot.web

import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.google.gson.JsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HostMessagesTest {
    /** `src/web/receive-calls.test.ts` runs the same calls as JavaScript and checks what the page gets. */
    private val cases: JsonArray =
        checkNotNull(javaClass.getResourceAsStream("/receive-calls.json")) { "receive-calls.json is not on the test classpath" }
            .use { JsonParser.parseString(it.reader(Charsets.UTF_8).readText()).asJsonArray }

    @Test
    fun `builds each call of the shared table exactly`() {
        assertTrue("only ${cases.size()} cases", cases.size() >= 10)
        for (case in cases.map { it.asJsonObject }) {
            assertEquals(case.get("name").asString, case.get("call").asString, receiveCall(case.getAsJsonObject("message")))
        }
    }

    @Test
    fun `a call holds nothing that could end a script element or a line`() {
        val message = JsonObject().apply { addProperty("text", "</script>\u2028\u2029\n") }

        val call = receiveCall(message)

        assertEquals(null, Regex("[<\u2028\u2029\n]").find(call)?.value)
    }

    @Test
    fun `takes a message of a known type`() {
        val incoming = Incoming(setOf("ready", "rendered"))

        val message = incoming.parse("""{"type":"rendered","id":3,"ok":true,"timedOut":false}""")

        assertEquals("rendered", message?.get("type")?.asString)
        assertEquals(3, message?.get("id")?.asInt)
        assertEquals(0, incoming.dropped)
    }

    @Test
    fun `drops and counts a message of an unknown type`() {
        val incoming = Incoming(setOf("ready"))

        assertNull(incoming.parse("""{"type":"open-file","path":"/etc/passwd"}"""))
        assertEquals(1, incoming.dropped)
    }

    @Test
    fun `drops and counts what is not a message at all`() {
        val incoming = Incoming(setOf("ready"))
        val broken = listOf("""{"type":"ready"""", "", "null", "[1,2]", "\"ready\"", "7", """{"type":7}""", """{"type":null}""", """{"kind":"ready"}""", """{"type":{"a":1}}""")

        for (text in broken) assertNull(text, incoming.parse(text))

        assertEquals(broken.size, incoming.dropped)
    }
}
