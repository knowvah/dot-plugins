package com.knowvah.dot.markdown

import com.google.gson.JsonArray
import com.google.gson.JsonParser
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DotMarkdownResourcesTest {
    private val resources = DotMarkdownResources { MarkdownSettings("neato", useCurrentColor = true) }

    /** `src/web/markdown/settings-script.test.ts` runs the same scripts as JavaScript and reads the values back. */
    private val cases: JsonArray =
        checkNotNull(javaClass.getResourceAsStream("/markdown-settings.json")) { "markdown-settings.json is not on the test classpath" }
            .use { JsonParser.parseString(it.reader(Charsets.UTF_8).readText()).asJsonArray }

    private fun text(name: String): String = String(checkNotNull(resources.loadResource(name)) { "no $name" }.content, Charsets.UTF_8)

    @Test
    fun `the preview loads the settings before the script that reads them`() {
        assertEquals(listOf("dot-markdown-settings.js", "dot-markdown.js"), DotMarkdownResources.SCRIPTS)
        assertEquals(listOf("dot-markdown.css"), DotMarkdownResources.STYLES)
    }

    @Test
    fun `provides every name it gives the preview`() {
        for (name in DotMarkdownResources.SCRIPTS + DotMarkdownResources.STYLES) {
            assertTrue(name, resources.canProvide(name))
            assertNotNull(name, resources.loadResource(name))
        }
    }

    @Test
    fun `declines a name that is not ours`() {
        val others = listOf(
            "", "markdown.js", "preview.js", "explorer.js", "preview.css", "default.css", "mermaid.js",
            "THIRD_PARTY_NOTICES.txt", "DOT-MARKDOWN.JS", "dot-markdown.js ", "dot-markdown.js?x=1", "dot-markdown.js#a",
            "dot-markdown.jsx", "dot-markdown", "web/dot-markdown.js", "/dot-markdown.js", "./dot-markdown.js",
        )
        for (name in others) {
            assertFalse(name, resources.canProvide(name))
            assertNull(name, resources.loadResource(name))
        }
    }

    @Test
    fun `declines a name that climbs out of its folder`() {
        val climbing = listOf(
            "..", "../web/markdown.js", "../THIRD_PARTY_NOTICES.txt", "dot-markdown.js/../preview.js",
            "../META-INF/plugin.xml", "..\\web\\markdown.js", "%2e%2e/web/markdown.js", "dot-markdown.css/..",
        )
        for (name in climbing) {
            assertFalse(name, resources.canProvide(name))
            assertNull(name, resources.loadResource(name))
        }
    }

    @Test
    fun `serves the built script as JavaScript`() {
        val served = checkNotNull(resources.loadResource("dot-markdown.js"))
        val built = checkNotNull(javaClass.getResourceAsStream("/web/markdown.js")) { "web/markdown.js is not built" }.use { it.readBytes() }

        assertArrayEquals(built, served.content)
        assertTrue("only ${built.size} bytes", built.size > 100_000)
        assertEquals("text/javascript", served.type)
    }

    @Test
    fun `serves the styles of a drawing and of an error box as CSS`() {
        val served = checkNotNull(resources.loadResource("dot-markdown.css"))

        assertEquals("text/css", served.type)
        assertTrue(text("dot-markdown.css").contains(".dot-diagram svg {"))
        assertTrue(text("dot-markdown.css").contains(".dot-diagram-error {"))
    }

    @Test
    fun `the settings script sets exactly the two values, as JSON`() {
        assertEquals("""window.dotMarkdownSettings = {"defaultEngine":"neato","useCurrentColor":true};""", text("dot-markdown-settings.js"))
        assertEquals("text/javascript", resources.loadResource("dot-markdown-settings.js")?.type)
    }

    @Test
    fun `the settings script holds the settings of the moment it is asked for`() {
        var now = MarkdownSettings("dot", useCurrentColor = false)
        val following = DotMarkdownResources { now }
        fun script() = String(following.loadResource("dot-markdown-settings.js")!!.content, Charsets.UTF_8)

        assertEquals("""window.dotMarkdownSettings = {"defaultEngine":"dot","useCurrentColor":false};""", script())
        now = MarkdownSettings("circo", useCurrentColor = true)
        assertEquals("""window.dotMarkdownSettings = {"defaultEngine":"circo","useCurrentColor":true};""", script())
    }

    @Test
    fun `writes each settings script of the shared table exactly`() {
        assertTrue("only ${cases.size()} cases", cases.size() >= 5)
        for (case in cases.map { it.asJsonObject }) {
            val settings = MarkdownSettings(case.get("defaultEngine").asString, case.get("useCurrentColor").asBoolean)

            assertEquals(case.get("name").asString, case.get("script").asString, settingsScript(settings))
        }
    }

    @Test
    fun `the settings message is the same JSON as the script holds`() {
        val settings = MarkdownSettings("fdp", useCurrentColor = true)

        assertEquals("""{"defaultEngine":"fdp","useCurrentColor":true}""", settingsJson(settings))
        assertEquals("window.dotMarkdownSettings = ${settingsJson(settings)};", settingsScript(settings))
    }
}
