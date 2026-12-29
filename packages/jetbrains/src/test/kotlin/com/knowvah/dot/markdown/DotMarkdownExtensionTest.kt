package com.knowvah.dot.markdown

import com.intellij.openapi.editor.Editor
import com.intellij.openapi.extensions.ExtensionPointName
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.settings.DotSettings
import com.knowvah.dot.settings.DotSettingsValues
import javax.swing.JComponent
import javax.swing.JPanel
import kotlin.coroutines.Continuation
import org.intellij.plugins.markdown.extensions.MarkdownBrowserPreviewExtension
import org.intellij.plugins.markdown.ui.preview.BrowserPipe
import org.intellij.plugins.markdown.ui.preview.MarkdownHtmlPanel

/** What a preview's pipe was asked to send. */
private class RecordingPipe : BrowserPipe {
    val sent = mutableListOf<Pair<String, String>>()

    override fun send(type: String, data: String) {
        sent += type to data
    }

    override fun subscribe(type: String, handler: BrowserPipe.Handler) = Unit
    override fun removeSubscription(type: String, handler: BrowserPipe.Handler) = Unit
    override fun dispose() = Unit
}

/** A preview with no browser in it. */
private class FakePanel(private val pipe: BrowserPipe?) : MarkdownHtmlPanel {
    override fun getComponent(): JComponent = JPanel()
    override fun setHtml(html: String, initialScrollOffset: Int, document: VirtualFile?) = Unit
    override fun reloadWithOffset(offset: Int) = Unit
    override fun addScrollListener(listener: MarkdownHtmlPanel.ScrollListener?) = Unit
    override fun removeScrollListener(listener: MarkdownHtmlPanel.ScrollListener?) = Unit
    override suspend fun scrollTo(editor: Editor, line: Int) = Unit
    override fun getBrowserPipe(): BrowserPipe? = pipe
    override fun dispose() = Unit
}

class DotMarkdownExtensionTest : BasePlatformTestCase() {
    private val settings get() = DotSettings.getInstance()
    private val pipe = RecordingPipe()

    override fun setUp() {
        super.setUp()
        settings.loadState(DotSettings.State())
    }

    override fun tearDown() {
        try {
            settings.loadState(DotSettings.State())
        } finally {
            super.tearDown()
        }
    }

    private fun extensionFor(panel: MarkdownHtmlPanel): MarkdownBrowserPreviewExtension =
        DotMarkdownExtension.Provider().createBrowserExtension(panel).also { Disposer.register(testRootDisposable, it) }

    private fun settingsScript(extension: MarkdownBrowserPreviewExtension): String =
        String(extension.resourceProvider.loadResource(DotMarkdownResources.SETTINGS_SCRIPT)!!.content, Charsets.UTF_8)

    fun testTheMarkdownPreviewIsGivenTheExtension() {
        val point = ExtensionPointName.create<MarkdownBrowserPreviewExtension.Provider>("org.intellij.markdown.browserPreviewExtensionProvider")

        assertEquals(1, point.extensionList.count { it is DotMarkdownExtension.Provider })
    }

    fun testItNamesItsScriptsAndStylesAndProvidesThem() {
        val extension = extensionFor(FakePanel(pipe))

        assertEquals(listOf("dot-markdown-settings.js", "dot-markdown.js"), extension.scripts)
        assertEquals(listOf("dot-markdown.css"), extension.styles)
        for (name in extension.scripts + extension.styles) {
            assertTrue(name, extension.resourceProvider.canProvide(name))
            assertNotNull(name, extension.resourceProvider.loadResource(name))
        }
        assertFalse(extension.resourceProvider.canProvide("default.css"))
    }

    fun testTheSettingsScriptHoldsTheSettingsInUse() {
        val extension = extensionFor(FakePanel(pipe))
        assertEquals("""window.dotMarkdownSettings = {"defaultEngine":"dot","useCurrentColor":false};""", settingsScript(extension))

        settings.update(DotSettingsValues("neato", 60.0, useCurrentColor = true))

        assertEquals("""window.dotMarkdownSettings = {"defaultEngine":"neato","useCurrentColor":true};""", settingsScript(extension))
    }

    fun testAStoredEngineThatIsNoEngineReachesThePageAsDot() {
        settings.loadState(DotSettings.State().apply { defaultEngine = "</script>" })

        assertEquals("""window.dotMarkdownSettings = {"defaultEngine":"dot","useCurrentColor":false};""", settingsScript(extensionFor(FakePanel(pipe))))
    }

    fun testAChangeOfSettingsIsSentThroughThePipeOnce() {
        extensionFor(FakePanel(pipe))

        settings.update(DotSettingsValues("circo", 60.0, useCurrentColor = true))

        assertEquals(listOf("dot.settings" to """{"defaultEngine":"circo","useCurrentColor":true}"""), pipe.sent)
    }

    fun testEveryOpenPreviewIsSentTheChange() {
        val other = RecordingPipe()
        extensionFor(FakePanel(pipe))
        extensionFor(FakePanel(other))

        settings.update(DotSettingsValues("fdp", 60.0, useCurrentColor = false))

        assertEquals(pipe.sent, other.sent)
        assertEquals(1, other.sent.size)
    }

    fun testNothingIsSentBeforeASettingChanges() {
        extensionFor(FakePanel(pipe))

        assertTrue(pipe.sent.isEmpty())
    }

    fun testAPreviewWithoutAPipeIsLeftAlone() {
        val extension = extensionFor(FakePanel(null))

        settings.update(DotSettingsValues("neato", 60.0, useCurrentColor = true))

        // The next preview to open reads the new settings from its settings script.
        assertEquals("""window.dotMarkdownSettings = {"defaultEngine":"neato","useCurrentColor":true};""", settingsScript(extension))
    }

    fun testNothingIsSentAfterThePreviewIsClosed() {
        val extension = extensionFor(FakePanel(pipe))

        Disposer.dispose(extension)
        settings.update(DotSettingsValues("neato", 60.0, useCurrentColor = true))

        assertTrue(pipe.sent.isEmpty())
    }
}
