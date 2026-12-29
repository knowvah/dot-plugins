package com.knowvah.dot.web

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val POLICY_HEADER = "Content-Security-Policy"

class PageServerTest {
    private val resources = mapOf(
        "web/preview.js" to "preview script",
        "web/explorer.js" to "explorer script",
        "web/preview.css" to "body { margin: 0; }",
        "META-INF/plugin.xml" to "<idea-plugin/>",
    )
    private val server = PageServer(resource = { resources[it]?.toByteArray() })

    private fun Answer.text() = bytes.toString(Charsets.UTF_8)

    private fun nonceOf(policy: String) = Regex("script-src 'nonce-([^']+)'").find(policy)!!.groupValues[1]

    @Test
    fun `the explorer page carries exactly the explorer's policy`() {
        val answer = server.answer("/explorer.html", null)!!
        val nonce = nonceOf(answer.headers.getValue(POLICY_HEADER))

        assertEquals(
            "default-src 'none'; script-src 'nonce-$nonce'; worker-src blob:; img-src blob:; " +
                "style-src 'nonce-$nonce'; connect-src 'self'",
            answer.headers[POLICY_HEADER],
        )
        assertEquals("text/html; charset=utf-8", answer.contentType)
    }

    @Test
    fun `the explorer page's script and style carry the nonce of its policy`() {
        val answer = server.answer("/explorer.html", null)!!
        val nonce = nonceOf(answer.headers.getValue(POLICY_HEADER))
        val html = answer.text()

        assertTrue(html, html.contains("""<script nonce="$nonce" src="/web/explorer.js"></script>"""))
        assertTrue(html, html.contains("""<style nonce="$nonce">"""))
        assertEquals(2, Regex("nonce=\"").findAll(html).count())
    }

    @Test
    fun `the explorer page has the bar, the reload button and the stage`() {
        val html = server.answer("/explorer.html", null)!!.text()

        assertTrue(html, html.contains("""<div id="changed" role="status" hidden><span id="notice"></span> <button id="reload" type="button">Reload</button></div>"""))
        assertTrue(html, html.contains("""<div id="stage"></div>"""))
    }

    @Test
    fun `the preview page carries exactly the preview's policy`() {
        val answer = server.answer("/preview.html", null)!!
        val nonce = nonceOf(answer.headers.getValue(POLICY_HEADER))

        assertEquals(
            "default-src 'none'; script-src 'nonce-$nonce'; worker-src blob:; img-src data:; " +
                "style-src-elem 'nonce-$nonce'; style-src-attr 'unsafe-inline'; connect-src 'self'",
            answer.headers[POLICY_HEADER],
        )
    }

    @Test
    fun `the preview page holds its styles under the nonce, and its stage before its script`() {
        val answer = server.answer("/preview.html", null)!!
        val nonce = nonceOf(answer.headers.getValue(POLICY_HEADER))
        val html = answer.text()

        assertTrue(html, html.contains("""<style nonce="$nonce">body { margin: 0; }</style>"""))
        assertTrue(html, html.indexOf("""<div id="stage"></div>""") in 0 until html.indexOf("""<script nonce="$nonce" src="/web/preview.js">"""))
    }

    @Test
    fun `each answer of a page has a new nonce`() {
        val first = nonceOf(server.answer("/preview.html", null)!!.headers.getValue(POLICY_HEADER))
        val second = nonceOf(server.answer("/preview.html", null)!!.headers.getValue(POLICY_HEADER))

        assertNotEquals(first, second)
    }

    @Test
    fun `a nonce is 16 random bytes in base64`() {
        val nonce = nonceOf(server.answer("/preview.html", null)!!.headers.getValue(POLICY_HEADER))

        assertEquals(16, java.util.Base64.getDecoder().decode(nonce).size)
    }

    @Test
    fun `a page script comes from the classpath as JavaScript`() {
        val answer = server.answer("/web/preview.js", null)!!

        assertEquals("preview script", answer.text())
        assertEquals("text/javascript; charset=utf-8", answer.contentType)
        assertNull(answer.headers[POLICY_HEADER])
    }

    @Test
    fun `nothing is ever cached, so an updated plugin never runs an old script`() {
        assertEquals("no-store", server.answer("/web/preview.js", null)!!.headers["Cache-Control"])
        assertEquals("no-store", server.answer("/preview.html", null)!!.headers["Cache-Control"])
    }

    @Test
    fun `there is no answer outside the known paths`() {
        val unknown = listOf(
            "/", "", "/index.html", "/preview.html/", "/web/", "/web/missing.js", "/web/preview.css",
            "/web/../META-INF/plugin.xml", "/web/..%2FMETA-INF/plugin.xml", "/web/sub/preview.js", "/META-INF/plugin.xml",
            "/web/preview.js/../../META-INF/plugin.xml", "/source", "/file",
        )

        for (path in unknown) assertNull(path, server.answer(path, null))
    }

    @Test
    fun `a caller's route answers with its query`() {
        val routed = PageServer(
            routes = mapOf("/source" to { query -> Answer("text ${query["id"]} ${query["x"]}".toByteArray(), "text/plain; charset=utf-8") }),
            resource = { null },
        )

        assertEquals("text 7 a b&c", routed.answer("/source", "id=7&x=a%20b%26c")!!.text())
        assertEquals("text null null", routed.answer("/source", null)!!.text())
    }

    @Test
    fun `a route may have no answer`() {
        val routed = PageServer(routes = mapOf("/file" to { null }), resource = { null })

        assertNull(routed.answer("/file", "v=1"))
    }

    @Test
    fun `a URL is answered only at the origin`() {
        assertArrayEquals("preview script".toByteArray(), server.answerUrl("https://dot-jetbrains.invalid/web/preview.js")!!.bytes)
        assertArrayEquals("preview script".toByteArray(), server.answerUrl("https://dot-jetbrains.invalid/web/preview.js?x=1#top")!!.bytes)
        assertNull(server.answerUrl("https://dot-jetbrains.invalid.example.com/web/preview.js"))
        assertNull(server.answerUrl("http://dot-jetbrains.invalid/web/preview.js"))
        assertNull(server.answerUrl("https://example.com/web/preview.js"))
    }

    @Test
    fun `the real classpath holds no script in a unit test, and that is no answer`() {
        assertNull(PageServer().answer("/web/no-such-script.js", null))
    }

    @Test
    fun `requests are told apart by where they go`() {
        assertEquals(Target.OWN, targetOf("https://dot-jetbrains.invalid/preview.html"))
        assertEquals(Target.OWN, targetOf("https://dot-jetbrains.invalid"))
        assertEquals(Target.BROWSER, targetOf("blob:https://dot-jetbrains.invalid/0f8e1c"))
        assertEquals(Target.BROWSER, targetOf("data:image/png;base64,AAAA"))
        assertEquals(Target.BROWSER, targetOf("about:blank"))
        assertEquals(Target.REFUSED, targetOf("https://example.com/"))
        assertEquals(Target.REFUSED, targetOf("https://dot-jetbrains.invalid.example.com/"))
        assertEquals(Target.REFUSED, targetOf("file:///etc/passwd"))
        assertEquals(Target.REFUSED, targetOf("blob:https://example.com/0f8e1c"))
        assertEquals(Target.REFUSED, targetOf("javascript:alert(1)"))
    }

    @Test
    fun `a page may only go to its own origin`() {
        assertTrue(mayNavigate("https://dot-jetbrains.invalid/preview.html"))
        assertTrue(mayNavigate("about:blank"))
        assertTrue(!mayNavigate("https://example.com/"))
        assertTrue(!mayNavigate("data:text/html,<p>x</p>"))
        assertTrue(!mayNavigate("blob:https://dot-jetbrains.invalid/0f8e1c"))
    }

    @Test
    fun `an answer goes out in the pieces the browser asks for`() {
        val pieces = Pieces("abcdefg".toByteArray())
        val out = ByteArray(3)

        assertEquals(3, pieces.next(out, 3))
        assertEquals("abc", out.toString(Charsets.UTF_8))
        assertEquals(3, pieces.next(out, 3))
        assertEquals("def", out.toString(Charsets.UTF_8))
        assertEquals(1, pieces.next(out, 3))
        assertEquals("gef", out.toString(Charsets.UTF_8))
        assertEquals(0, pieces.next(out, 3))
    }

    @Test
    fun `a piece is no longer than what was asked for`() {
        val out = ByteArray(8)

        assertEquals(2, Pieces("abcdefg".toByteArray()).next(out, 2))
        assertEquals("ab", out.copyOf(2).toString(Charsets.UTF_8))
        assertEquals(0.toByte(), out[2])
    }

    @Test
    fun `an answer with nothing in it has no pieces`() {
        assertEquals(0, Pieces(ByteArray(0)).next(ByteArray(4), 4))
    }

    @Test
    fun `an answer is found and its type goes out without the character set`() {
        val answer = Answer("x".toByteArray(), "text/html; charset=utf-8")

        assertEquals(200, statusOf(answer))
        assertEquals("text/html", mimeTypeOf(answer))
        assertEquals("image/svg+xml", mimeTypeOf(Answer("x".toByteArray(), "image/svg+xml")))
    }

    @Test
    fun `no answer is not found, as plain text`() {
        assertEquals(404, statusOf(null))
        assertEquals("text/plain", mimeTypeOf(null))
    }
}
