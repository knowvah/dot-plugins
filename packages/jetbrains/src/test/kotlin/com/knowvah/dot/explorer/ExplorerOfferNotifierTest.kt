package com.knowvah.dot.explorer

import com.intellij.notification.Notification
import com.intellij.notification.NotificationType
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.FileEditorManagerTestCase
import com.intellij.testFramework.PlatformTestUtil
import com.knowvah.dot.preview.PreviewController

private const val LARGE = "This graph is large, so its preview may be slow. The explorer is made for large graphs."
private const val TIMED_OUT =
    "The preview ran out of time. The explorer is made for large graphs, and gives their layout up to 2 hours."

/**
 * The two offers. Each test has file names of its own: a file is offered the explorer once for as long as the IDE
 * runs, and the tests share one IDE.
 */
class ExplorerOfferNotifierTest : FileEditorManagerTestCase() {
    private val notifier get() = ExplorerOfferNotifier(project)

    private fun explorerTabs() = manager!!.openFiles.filterIsInstance<ExplorerVirtualFile>()

    private fun large(name: String): VirtualFile =
        myFixture.addFileToProject(name, "digraph { a -> b }" + " ".repeat(LARGE_FILE_BYTES.toInt())).virtualFile

    private fun small(name: String): VirtualFile = myFixture.addFileToProject(name, "digraph { a -> b }").virtualFile

    private fun shown(): List<Notification> = notificationsOf(project, testRootDisposable)

    fun testALargeDotFileThatIsSelectedTwiceIsOfferedTheExplorerOnce() {
        val file = large("selected-twice.gv")
        val shown = shown()

        notifier.selected(file)
        notifier.selected(file)

        assertEquals(listOf(LARGE), shown.map { it.content })
        assertEquals(NotificationType.INFORMATION, shown.single().type)
        assertEquals("DOT", shown.single().groupId)
        assertEquals(listOf("Open in Explorer"), shown.single().actions.map { it.templateText })
    }

    fun testASmallFileAndAFileThatIsNotDotAreNotOffered() {
        val text = myFixture.addFileToProject("large.txt", " ".repeat(LARGE_FILE_BYTES.toInt())).virtualFile
        val shown = shown()

        notifier.selected(small("small.gv"))
        notifier.selected(text)
        notifier.selected(null)
        notifier.selected(ExplorerVirtualFile(large("explored-already.gv")))

        assertTrue(shown.isEmpty())
    }

    fun testTheOffersButtonOpensTheExplorer() {
        val file = large("button.gv")
        val shown = shown()
        notifier.selected(file)

        Notification.fire(shown.single(), shown.single().actions.single(), null)

        assertEquals(listOf("Explore button.gv"), explorerTabs().map { it.name })
        assertTrue(shown.single().isExpired)
    }

    /** Through `plugin.xml`: the IDE tells of a new selection a little later, on its event queue. */
    fun testSelectingALargeFilesEditorInTheIdeBringsTheOfferOnce() {
        val file = large("opened-in-the-ide.gv")
        val other = small("beside-it.gv")
        val shown = shown()

        for (next in listOf(file, other, file)) {
            manager!!.openFile(next, true)
            PlatformTestUtil.dispatchAllEventsInIdeEventQueue()
        }

        assertEquals(listOf(LARGE), shown.map { it.content })
    }

    fun testAPreviewThatTimesOutBringsTheOtherOfferOnce() {
        val file = small("slow.gv")
        val shown = shown()
        val bus = project.messageBus.syncPublisher(PreviewController.TIMED_OUT)

        bus.previewTimedOut(file)
        bus.previewTimedOut(file)

        assertEquals(listOf(TIMED_OUT), shown.map { it.content })
        assertEquals(listOf("Open in Explorer"), shown.single().actions.map { it.templateText })
    }

    fun testALargeFileThatAlsoTimesOutIsOfferedOnce() {
        val file = large("large-and-slow.gv")
        val shown = shown()

        notifier.selected(file)
        notifier.previewTimedOut(file)

        assertEquals(listOf(LARGE), shown.map { it.content })
    }

    fun testAFileTheUserOpenedInTheExplorerIsNeverOffered() {
        val file = large("found-it-myself.gv")
        ExplorerService.getInstance(project).open(file)
        val shown = shown()

        notifier.selected(file)
        notifier.previewTimedOut(file)

        assertTrue(shown.isEmpty())
    }

    fun testAFileThatCannotBeReadIsSaidSo() {
        val shown = shown()

        tellCouldNotOpen(project)

        assertEquals(listOf("The explorer could not open this file: it could not be read."), shown.map { it.content })
        assertEquals(NotificationType.ERROR, shown.single().type)
    }
}
