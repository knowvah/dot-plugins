package com.knowvah.dot.preview

import com.intellij.openapi.fileEditor.FileEditorPolicy
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.TextEditorWithPreview.Layout
import com.intellij.openapi.fileEditor.ex.FileEditorProviderManager
import com.intellij.openapi.util.Disposer
import com.intellij.testFramework.fixtures.BasePlatformTestCase

class DotPreviewEditorProviderTest : BasePlatformTestCase() {
    private val provider = DotPreviewEditorProvider()

    private fun fileNamed(name: String) = myFixture.configureByText(name, "digraph { a -> b }").virtualFile

    fun testTakesDotAndGvFiles() {
        assertTrue(provider.accept(project, fileNamed("a.dot")))
        assertTrue(provider.accept(project, fileNamed("b.GV")))
    }

    fun testLeavesOtherFilesAlone() {
        assertFalse(provider.accept(project, fileNamed("a.txt")))
        assertFalse(provider.accept(project, fileNamed("dot.md")))
    }

    fun testStandsInForThePlainTextEditor() {
        assertEquals(FileEditorPolicy.HIDE_DEFAULT_EDITOR, provider.policy)
        assertEquals("dot-preview", provider.editorTypeId)
    }

    fun testIsRegisteredForDotFiles() {
        val providers = FileEditorProviderManager.getInstance().getProviderList(project, fileNamed("a.dot"))

        assertEquals(listOf("dot-preview"), providers.map { it.editorTypeId })
    }

    fun testOpensTheSourceBesideItsPreview() {
        val file = fileNamed("a.dot")

        val editor = provider.createEditor(project, file) as TextEditorWithPreview
        try {
            assertNotNull(editor.component)
            assertEquals(Layout.SHOW_EDITOR_AND_PREVIEW, editor.getLayout())
            assertEquals("digraph { a -> b }", editor.textEditor.editor.document.text)
            val preview = editor.previewEditor as DotPreviewEditor
            assertEquals(file, preview.file)
            assertEquals("DOT Preview", preview.name)
            assertFalse(preview.isModified)
            assertTrue(preview.isValid)
        } finally {
            Disposer.dispose(editor)
        }
    }
}
