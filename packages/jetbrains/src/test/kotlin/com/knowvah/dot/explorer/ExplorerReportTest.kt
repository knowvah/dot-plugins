package com.knowvah.dot.explorer

import com.intellij.testFramework.FileEditorManagerTestCase

/** What the smoke run reads from an explorer tab: what its page last said of the file and of its layout. */
class ExplorerReportTest : FileEditorManagerTestCase() {
    fun testNothingIsKnownBeforeThePageSpeaks() {
        assertEquals(ExplorerReport(null, null, null, null, null), explorerReport(null, null))
    }

    fun testAResultGivesTheStatusAndTheCounts() {
        val report = explorerReport(message("""{"type":"result","result":{"status":"ready","nodes":4,"edges":3}}"""), null)

        assertEquals(ExplorerReport("ready", 4, 3, null, null), report)
    }

    fun testALayoutGivesItsStateAndItsEngine() {
        val report = explorerReport(null, message("""{"type":"layout","state":"done","engine":"neato","ms":12}"""))

        assertEquals(ExplorerReport(null, null, null, "done", "neato"), report)
    }

    fun testAResultThatIsNoObjectAndAnEngineThatIsNoneAreLeftOut() {
        val report = explorerReport(message("""{"type":"result","result":"ready"}"""), message("""{"type":"layout","state":"done","engine":"bash"}"""))

        assertEquals(ExplorerReport(null, null, null, "done", null), report)
    }

    fun testTheEditorKeepsWhatItsPageLastSaid() {
        val file = myFixture.addFileToProject("network.gv", "digraph { a -> b }").virtualFile
        ExplorerService.getInstance(project).open(file)
        val editor = ExplorerService.getInstance(project).editorFor(file)!!
        assertEquals(ExplorerReport(null, null, null, null, null), editor.report)

        editor.received(message("""{"type":"layout","state":"started","engine":"dot"}"""))
        editor.received(message("""{"type":"layout","state":"done","engine":"dot","ms":5}"""))
        editor.received(message("""{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}"""))
        editor.received(message("""{"type":"received","byteLength":18}"""))

        assertEquals(ExplorerReport("ready", 2, 1, "done", "dot"), editor.report)
        assertEquals("Explore network.gv (dot)", (editor.file as ExplorerVirtualFile).presentableName)
    }
}
