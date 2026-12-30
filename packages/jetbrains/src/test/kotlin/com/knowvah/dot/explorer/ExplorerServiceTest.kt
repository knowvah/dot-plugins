package com.knowvah.dot.explorer

import com.intellij.openapi.fileEditor.FileEditorPolicy
import com.intellij.openapi.project.DumbService
import com.intellij.openapi.util.Disposer
import com.intellij.testFramework.FileEditorManagerTestCase
import com.intellij.testFramework.PlatformTestUtil
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.preview.DotPreviewEditorProvider
import com.knowvah.dot.settings.DotSettings

/** How long the test waits for a file to be read on another thread. */
private const val READ_WAIT_NANOS = 10_000_000_000L

/** With the IDE's real editor manager: the light fixture's own opens text editors only, and asks no provider. */
class ExplorerServiceTest : FileEditorManagerTestCase() {
    private val service get() = ExplorerService.getInstance(project)
    private val editors get() = manager!!

    private fun explorerTabs() = editors.openFiles.filterIsInstance<ExplorerVirtualFile>()

    fun testOpeningAFileShowsOneTabNamedAfterIt() {
        val file = myFixture.addFileToProject("network.gv", "digraph { a -> b }").virtualFile

        service.open(file)

        assertEquals(listOf("Explore network.gv"), explorerTabs().map { it.name })
        assertSame(file, explorerTabs().single().source)
        assertInstanceOf(editors.getEditors(explorerTabs().single()).single(), ExplorerEditor::class.java)
    }

    fun testOpeningItAgainSelectsTheSameTab() {
        val file = myFixture.addFileToProject("network.gv", "digraph { a -> b }").virtualFile
        val other = myFixture.addFileToProject("other.dot", "graph { x }").virtualFile
        service.open(file)
        val first = service.editorFor(file)
        service.open(other)

        service.open(file)

        assertEquals(listOf("Explore network.gv", "Explore other.dot"), explorerTabs().map { it.name }.sorted())
        assertSame(first, service.editorFor(file))
        assertEquals("Explore network.gv", editors.selectedFiles.single().name)
    }

    fun testTheEditorOfAFileIsFoundOnlyWhileItsTabIsOpen() {
        val file = myFixture.addFileToProject("network.gv", "digraph { a -> b }").virtualFile
        assertNull(service.editorFor(file))

        service.open(file)
        val editor = service.editorFor(file)!!

        editors.closeFile(explorerTabs().single())
        assertNull(service.editorFor(file))
        assertTrue(Disposer.isDisposed(editor))
        assertTrue(Disposer.isDisposed(editor.browser))
    }

    /** A large file takes seconds to read; the tab may be gone when the bytes arrive. */
    fun testAFileReadForATabThatHasClosedIsDropped() {
        val closing = myFixture.addFileToProject("closing.gv", "digraph { a -> b }").virtualFile
        val staying = myFixture.addFileToProject("staying.gv", "graph { x }").virtualFile
        service.open(closing)
        service.open(staying)
        val closed = service.editorFor(closing)!!
        val open = service.editorFor(staying)!!
        val dropped = mutableListOf<Loaded?>()
        val delivered = mutableListOf<Loaded?>()

        // Both are read on another thread and handed over on this one, which does not look at its queue until below.
        closed.read(dropped::add)
        open.read(delivered::add)
        editors.closeFile(explorerTabs().single { it.source == closing })
        assertTrue(closed.isDisposed)
        assertFalse(open.isDisposed)
        val deadline = System.nanoTime() + READ_WAIT_NANOS
        while (delivered.isEmpty() && System.nanoTime() < deadline) PlatformTestUtil.dispatchAllEventsInIdeEventQueue()
        PlatformTestUtil.dispatchAllEventsInIdeEventQueue()

        assertEquals("graph { x }", delivered.single()?.bytes?.toString(Charsets.UTF_8))
        assertEquals(emptyList<Loaded?>(), dropped)
    }

    fun testTwoFilesOfTheSameNameHaveATabEach() {
        val first = myFixture.addFileToProject("a/network.gv", "digraph { a -> b }").virtualFile
        val second = myFixture.addFileToProject("b/network.gv", "graph { x }").virtualFile

        service.open(first)
        service.open(second)
        service.open(first)

        assertEquals(listOf("Explore network.gv", "Explore network.gv"), explorerTabs().map { it.name })
        assertEquals(setOf(first, second), explorerTabs().map { it.source }.toSet())
        assertNotSame(service.editorFor(first), service.editorFor(second))
    }

    fun testAFileOpenedInTheExplorerIsNeverOffered() {
        val file = myFixture.addFileToProject("large.gv", "digraph { a -> b }").virtualFile

        service.open(file)

        assertFalse(ExplorerOffers.getInstance().forSize(file.url, LARGE_FILE_BYTES))
        assertFalse(ExplorerOffers.getInstance().forTimeout(file.url))
    }

    fun testOnlyTheExplorersOwnFileGetsAnExplorerAndNeverAPreview() {
        val file = myFixture.addFileToProject("network.gv", "digraph { a -> b }").virtualFile
        val provider = ExplorerEditorProvider()

        assertTrue(provider.accept(project, ExplorerVirtualFile(file)))
        assertFalse(provider.accept(project, file))
        assertFalse(DotPreviewEditorProvider().accept(project, ExplorerVirtualFile(file)))
        assertEquals(FileEditorPolicy.HIDE_DEFAULT_EDITOR, provider.policy)
        assertTrue(DumbService.isDumbAware(provider))
    }

    fun testTheTabsTitleGetsTheEngineThatPlacesTheNodes() {
        val file = myFixture.addFileToProject("network.gv", "digraph { a -> b }").virtualFile
        service.open(file)

        service.editorFor(file)!!.controller.handle(message("""{"type":"layout","state":"started","engine":"neato"}"""))

        assertEquals("Explore network.gv (neato)", explorerTabs().single().presentableName)
        assertEquals("Explore network.gv", explorerTabs().single().name)
    }

    fun testWhereTheControlsWerePutIsKeptForAllFiles() {
        val file = myFixture.addFileToProject("network.gv", "digraph { a -> b }").virtualFile
        val before = DotSettings.getInstance().controlsCorner
        service.open(file)
        try {
            service.editorFor(file)!!.controller.handle(message("""{"type":"controls-moved","corner":"top-left"}"""))

            assertEquals("top-left", DotSettings.getInstance().controlsCorner)
        } finally {
            DotSettings.getInstance().controlsCorner = before
        }
    }

    fun testAfterAPickTheServiceKnowsWhetherTheFileKeptItsOwnPositions() {
        val file = myFixture.addFileToProject("network.gv", "digraph { a -> b }").virtualFile
        val text = "digraph { a -> b }"
        assertFalse(service.keptOwnPositions(file))
        service.open(file)
        val controller = service.editorFor(file)!!.controller
        try {
            controller.handle(message("""{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}"""))
            EngineChoice.pick(project, file, text, "fdp")
            assertTrue(service.keptOwnPositions(file))

            controller.handle(message("""{"type":"layout","state":"started","engine":"fdp"}"""))
            EngineChoice.pick(project, file, text, "neato")
            assertFalse(service.keptOwnPositions(file))
        } finally {
            EngineChoice.clear(project, file)
        }
    }
}
