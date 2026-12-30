package com.knowvah.dot.lang

import com.intellij.icons.AllIcons
import com.intellij.openapi.fileTypes.FileTypeManager
import com.intellij.openapi.fileTypes.PlainTextFileType
import com.intellij.testFramework.fixtures.BasePlatformTestCase

/** The file type as `plugin.xml` registers it, asked of the IDE. */
class DotFileTypeTest : BasePlatformTestCase() {
    fun testFilesNamedDotOrGvInAnyLetterCaseHaveTheDotFileType() {
        for (name in listOf("a.gv", "a.dot", "A.DOT", "b.Gv")) {
            assertSame(name, DotFileType, FileTypeManager.getInstance().getFileTypeByFileName(name))
        }
        assertSame(DotFileType, myFixture.configureByText("a.dot", "graph {}").virtualFile.fileType)
        assertSame(DotFileType, myFixture.configureByText("b.gv", "graph {}").virtualFile.fileType)
    }

    fun testAnotherFileHasNot() {
        assertSame(PlainTextFileType.INSTANCE, FileTypeManager.getInstance().getFileTypeByFileName("a.txt"))
        assertNotSame(DotFileType, FileTypeManager.getInstance().getFileTypeByFileName("dot"))
    }

    fun testADotFileIsParsedAsDot() {
        val file = myFixture.configureByText("a.dot", "digraph { a -> b }")

        assertTrue(file.javaClass.name, file is DotFile)
        assertSame(DotLanguage, file.language)
        assertSame(DotFileType, file.fileType)
    }

    fun testTheFileTypeSaysWhatItIs() {
        assertEquals(
            listOf("KnowvahDOT", "DOT", "Graphviz DOT graph", "dot", AllIcons.FileTypes.Diagram, DotLanguage),
            listOf(DotFileType.name, DotFileType.displayName, DotFileType.description, DotFileType.defaultExtension, DotFileType.icon, DotFileType.language),
        )
    }
}
