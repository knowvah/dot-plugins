package com.knowvah.dot.lang

import com.intellij.testFramework.LightVirtualFile
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DotFilesTest {
    @Test
    fun `knows a DOT file by its extension, in any case`() {
        assertTrue(DotFiles.isDot("a.DOT"))
        assertTrue(DotFiles.isDot("b.gv"))
        assertTrue(DotFiles.isDot("archive.tar.Gv"))
    }

    @Test
    fun `does not take another file for DOT`() {
        assertFalse(DotFiles.isDot("c.txt"))
        assertFalse(DotFiles.isDot("dot"))
        assertFalse(DotFiles.isDot("graph.dot.bak"))
        assertFalse(DotFiles.isDot(""))
    }

    @Test
    fun `asks a file by its name`() {
        assertTrue(DotFiles.isDot(LightVirtualFile("a.gv")))
        assertFalse(DotFiles.isDot(LightVirtualFile("a.md")))
    }
}
