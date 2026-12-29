package com.knowvah.dot.preview

import com.google.gson.JsonParser
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.util.Disposer
import com.intellij.testFramework.fixtures.BasePlatformTestCase

/** What the smoke run reads from a preview: the page's word on the newest render, and on no other. */
class PreviewReportTest : BasePlatformTestCase() {
    private fun message(json: String) = JsonParser.parseString(json).asJsonObject

    fun testThePagesWordOnTheNewestRenderIsTheReport() {
        assertEquals(PreviewReport(ok = true, timedOut = false), previewReport(message("""{"type":"rendered","id":3,"ok":true,"timedOut":false}"""), 3))
        assertEquals(PreviewReport(ok = false, timedOut = true), previewReport(message("""{"type":"rendered","id":3,"ok":false,"timedOut":true}"""), 3))
    }

    fun testThereIsNoReportBeforeThePageHasSpokenOrForAnOlderRender() {
        assertNull(previewReport(null, 0))
        assertNull(previewReport(message("""{"type":"rendered","id":2,"ok":true,"timedOut":false}"""), 3))
        assertNull(previewReport(message("""{"type":"rendered","ok":true,"timedOut":false}"""), 3))
    }

    fun testAReportThatLeavesOutAFieldIsNotOk() {
        assertEquals(PreviewReport(ok = false, timedOut = false), previewReport(message("""{"type":"rendered","id":1}"""), 1))
    }

    fun testTheEditorKeepsWhatItsPageLastSaid() {
        val file = myFixture.addFileToProject("a.dot", "digraph { a -> b }").virtualFile
        val editor = DotPreviewEditor(project, file, FileDocumentManager.getInstance().getDocument(file)!!)
        Disposer.register(testRootDisposable, editor)
        assertNull(editor.report)

        // No render has been sent: the page of a test never listens. Id 0 stands for "the newest".
        editor.received(message("""{"type":"rendered","id":0,"ok":true,"timedOut":false}"""))
        assertEquals(PreviewReport(ok = true, timedOut = false), editor.report)

        editor.received(message("""{"type":"rendered","id":7,"ok":false,"timedOut":false}"""))
        assertNull(editor.report)
    }
}
