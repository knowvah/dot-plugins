package com.knowvah.dot.explorer

import com.intellij.openapi.command.WriteCommandAction
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.engine.EngineChoice

class ExplorerFileTest : BasePlatformTestCase() {
    fun testTheTextSentIsTheDocumentsWithUnsavedEdits() {
        val file = myFixture.addFileToProject("network.gv", "// engine: neato\ndigraph { a -> b }").virtualFile
        val document = FileDocumentManager.getInstance().getDocument(file)!!
        WriteCommandAction.runWriteCommandAction(project) { document.insertString(document.textLength, "\n// é unsaved") }
        assertTrue(FileDocumentManager.getInstance().isDocumentUnsaved(document))

        val loaded = loadFile(project, file)!!

        assertEquals("// engine: neato\ndigraph { a -> b }\n// é unsaved", String(loaded.bytes, Charsets.UTF_8))
        assertEquals("neato", loaded.engine)
    }

    fun testAFileTheIdeDoesNotLoadWholeIsReadFromDisk() {
        val file = myFixture.addFileToProject("huge.gv", "// engine: circo\ngraph { on -- disk }").virtualFile
        val document = FileDocumentManager.getInstance().getDocument(file)!!
        WriteCommandAction.runWriteCommandAction(project) { document.setText("graph { only -- the -- start }") }

        val loaded = loadFile(project, file, tooLarge = { true })!!

        assertEquals("// engine: circo\ngraph { on -- disk }", String(loaded.bytes, Charsets.UTF_8))
        assertEquals("circo", loaded.engine)
    }

    fun testTheRememberedEngineGoesWithTheFile() {
        val file = myFixture.addFileToProject("network.gv", "// engine: neato\ndigraph { a -> b }").virtualFile
        EngineChoice.pick(project, file, "// engine: neato\ndigraph { a -> b }", "fdp")
        try {
            assertEquals("fdp", loadFile(project, file)!!.engine)
            assertEquals("fdp", loadFile(project, file, tooLarge = { true })!!.engine)
        } finally {
            EngineChoice.clear(project, file)
        }
    }

    fun testAFileThatIsGoneCannotBeLoaded() {
        val file = myFixture.addFileToProject("gone.gv", "graph { a }").virtualFile
        WriteCommandAction.runWriteCommandAction(project) { file.delete(this) }

        assertNull(loadFile(project, file))
    }
}
