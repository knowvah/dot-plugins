package com.knowvah.dot.explorer

import com.intellij.testFramework.LightVirtualFile
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class ExplorerVirtualFileTest {
    private val source = LightVirtualFile("network.gv", "digraph { a -> b }")

    @Test
    fun `is named after the file it explores`() {
        val file = ExplorerVirtualFile(source)

        assertEquals("Explore network.gv", file.name)
        assertEquals("Explore network.gv", file.presentableName)
        assertSame(source, file.source)
    }

    @Test
    fun `two of the same file are one tab to the IDE`() {
        val other = LightVirtualFile("network.gv", "digraph { a -> b }")

        assertEquals(ExplorerVirtualFile(source), ExplorerVirtualFile(source))
        assertEquals(ExplorerVirtualFile(source).hashCode(), ExplorerVirtualFile(source).hashCode())
        assertNotEquals(ExplorerVirtualFile(source), ExplorerVirtualFile(other))
        assertFalse(ExplorerVirtualFile(source).equals(source))
    }

    @Test
    fun `is nothing a text editor or another plugin would open`() {
        val file = ExplorerVirtualFile(source)

        assertFalse(file.isWritable)
        assertTrue(file.fileType.isBinary)
        assertEquals("DOT Explorer", file.fileType.name)
    }
}
