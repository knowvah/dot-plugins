package com.knowvah.dot.preview

import com.intellij.openapi.fileEditor.TextEditorWithPreview.Layout
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PreviewSourceTest {
    private val source = PreviewSource()

    private fun textAt(id: String?) = source.answer(if (id == null) emptyMap() else mapOf("id" to id))?.bytes?.toString(Charsets.UTF_8)

    @Test
    fun `numbers the renders from one`() {
        assertEquals(1, source.keep("a"))
        assertEquals(2, source.keep("b"))
        assertEquals(2, source.newest)
    }

    @Test
    fun `serves the newest text as plain UTF-8 text`() {
        val id = source.keep("digraph { \"caf\u00e9\" }")

        val answer = source.answer(mapOf("id" to "$id"))!!

        assertEquals("digraph { \"caf\u00e9\" }", answer.bytes.toString(Charsets.UTF_8))
        assertEquals("text/plain; charset=utf-8", answer.contentType)
    }

    @Test
    fun `keeps the newest text only`() {
        val old = source.keep("old")
        val new = source.keep("new")

        assertNull(textAt("$old"))
        assertEquals("new", textAt("$new"))
    }

    @Test
    fun `has no answer for an id it never gave, or for none`() {
        source.keep("a")

        assertNull(textAt("2"))
        assertNull(textAt("0"))
        assertNull(textAt("one"))
        assertNull(textAt(null))
    }

    @Test
    fun `has no answer before any render`() {
        assertNull(textAt("0"))
        assertNull(textAt("1"))
    }

    @Test
    fun `gives an id with no text behind it`() {
        source.keep("a")

        val id = source.keepNothing()

        assertEquals(2, id)
        assertNull(textAt("1"))
        assertNull(textAt("2"))
    }

    @Test
    fun `a file under 500,000 bytes opens with editor and preview`() {
        assertEquals(Layout.SHOW_EDITOR_AND_PREVIEW, initialLayout(0))
        assertEquals(Layout.SHOW_EDITOR_AND_PREVIEW, initialLayout(499_999))
    }

    @Test
    fun `a file of 500,000 bytes or more opens with the editor only`() {
        assertEquals(Layout.SHOW_EDITOR, initialLayout(500_000))
        assertEquals(Layout.SHOW_EDITOR, initialLayout(80_000_000))
    }
}
