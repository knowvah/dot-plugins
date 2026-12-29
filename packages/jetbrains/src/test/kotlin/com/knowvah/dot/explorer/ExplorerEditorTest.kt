package com.knowvah.dot.explorer

import com.intellij.ide.ui.LafManager
import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.application.runWriteAction
import com.intellij.openapi.command.WriteCommandAction
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.preview.themeMessage

/** What the IDE tells an explorer tab's controller: `listenFor`, with a made-up page in place of the browser. */
class ExplorerEditorTest : BasePlatformTestCase() {
    private val host = FakeHost()
    private val page = FakePage()
    private val controller = ExplorerController(host, FileVersions(), page)
    private val documents get() = FileDocumentManager.getInstance()

    private fun listen(file: VirtualFile, tooLarge: (VirtualFile) -> Boolean = { false }) {
        Disposer.register(testRootDisposable, controller)
        listenFor(ExplorerTarget(project, file), controller, controller, tooLarge)
        open()
    }

    private fun open() {
        controller.handle(message("""{"type":"ready"}"""))
        host.finishRead()
    }

    private fun type(file: VirtualFile, text: String) {
        val document = documents.getDocument(file)!!
        WriteCommandAction.runWriteCommandAction(project) { document.insertString(document.textLength, text) }
    }

    private fun changes() = page.ofType("changed").size

    fun testTypingInTheFileTellsThePageOnce() {
        val file = myFixture.addFileToProject("a.gv", "digraph { a -> b }").virtualFile
        listen(file)

        type(file, "\n// one")
        type(file, "\n// two")

        assertEquals(1, changes())
    }

    fun testTypingInAnotherFileTellsItNothing() {
        val file = myFixture.addFileToProject("a.gv", "digraph { a -> b }").virtualFile
        val other = myFixture.addFileToProject("b.gv", "graph { x }").virtualFile
        listen(file)

        type(other, "\n// one")

        assertEquals(0, changes())
    }

    fun testSavingWhatThePageAlreadyShowsIsNoChange() {
        val file = myFixture.addFileToProject("a.gv", "digraph { a -> b }").virtualFile
        listen(file)
        type(file, "\n// one")
        open()
        assertEquals(1, changes())

        documents.saveDocument(documents.getDocument(file)!!)

        assertEquals("digraph { a -> b }\n// one", String(file.contentsToByteArray()))
        assertEquals(1, changes())
    }

    fun testAFileReadFromDiskIsChangedWhenTheDiskIs() {
        val file = myFixture.addFileToProject("a.gv", "digraph { a -> b }").virtualFile
        listen(file, tooLarge = { true })
        type(file, "\n// one")
        open()
        assertEquals(1, changes())

        documents.saveDocument(documents.getDocument(file)!!)

        assertEquals(2, changes())
    }

    fun testAFileNobodyHasOpenIsChangedWhenTheDiskIs() {
        val file = myFixture.tempDirFixture.createFile("quiet.gv", "digraph { a -> b }")
        assertNull("the IDE holds no document of it", documents.getCachedDocument(file))
        listen(file)

        runWriteAction { file.setBinaryContent("digraph { a -> c }".toByteArray()) }

        assertEquals(1, changes())
    }

    fun testANewEngineForTheFileLaysItOutAgain() {
        val file = myFixture.addFileToProject("a.gv", "digraph { a -> b }").virtualFile
        val other = myFixture.addFileToProject("b.gv", "graph { x }").virtualFile
        listen(file)
        controller.handle(message("""{"type":"layout","state":"started","engine":"dot"}"""))
        try {
            EngineChoice.pick(project, other, "graph { x }", "fdp")
            assertEquals(1, host.reads.size)

            EngineChoice.pick(project, file, "digraph { a -> b }", "fdp")
            assertEquals(2, host.reads.size)

            EngineChoice.clear(project, file)
            assertEquals(3, host.reads.size)
        } finally {
            EngineChoice.clear(project, other)
            EngineChoice.clear(project, file)
        }
    }

    fun testANewLookOfTheIdeReachesThePage() {
        val file = myFixture.addFileToProject("a.gv", "digraph { a -> b }").virtualFile
        listen(file)
        host.colors = LIGHT

        ApplicationManager.getApplication().messageBus.syncPublisher(LafManagerListener.TOPIC).lookAndFeelChanged(LafManager.getInstance())

        assertEquals(themeMessage(LIGHT), page.ofType("theme").last())
    }

    fun testAClosedTabIsToldNothing() {
        val file = myFixture.addFileToProject("a.gv", "digraph { a -> b }").virtualFile
        listen(file)
        controller.handle(message("""{"type":"layout","state":"started","engine":"dot"}"""))
        Disposer.dispose(controller)
        val sent = page.sent.size

        type(file, "\n// one")
        EngineChoice.pick(project, file, "digraph { a -> b }", "fdp")
        EngineChoice.clear(project, file)

        assertEquals(sent, page.sent.size)
        assertEquals(1, host.reads.size)
    }
}
