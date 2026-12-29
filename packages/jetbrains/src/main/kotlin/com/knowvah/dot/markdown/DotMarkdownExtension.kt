// SPDX-License-Identifier: MIT
package com.knowvah.dot.markdown

import com.intellij.openapi.application.ApplicationManager
import com.knowvah.dot.DotPlugin
import com.knowvah.dot.settings.DotSettings
import com.knowvah.dot.settings.DotSettingsListener
import java.util.concurrent.atomic.AtomicBoolean
import org.intellij.plugins.markdown.extensions.MarkdownBrowserPreviewExtension
import org.intellij.plugins.markdown.ui.preview.MarkdownHtmlPanel
import org.intellij.plugins.markdown.ui.preview.ResourceProvider

/**
 * Draws `dot` code blocks in the IDE's Markdown preview, as the VS Code extension does in VS Code's: it loads
 * `markdown.js` and its styles into the preview's page, where the script replaces each block with its drawing.
 *
 * Why this extension point, which is `@ApiStatus.Obsolete` (D6): it is the only way into the preview that the
 * plugin verifier accepts. The fence generator's `generateHtml` is `@ApiStatus.Internal`, and has no browser to
 * draw in; a preview panel of our own would replace the whole preview for every other plugin. No replacement is
 * named. Only this class and `dot-markdown.xml` know the extension point.
 *
 * One of these is made for each open preview, and disposed with it.
 */
class DotMarkdownExtension(private val panel: MarkdownHtmlPanel) : MarkdownBrowserPreviewExtension {
    init {
        if (FIRST_USE.compareAndSet(false, true)) DotPlugin.LOG.info("Markdown preview: dot code blocks are drawn as diagrams")
        ApplicationManager.getApplication().messageBus.connect(this)
            .subscribe(DotSettings.CHANGED, DotSettingsListener(::sendSettings))
    }

    override val scripts: List<String> get() = DotMarkdownResources.SCRIPTS

    override val styles: List<String> get() = DotMarkdownResources.STYLES

    override val resourceProvider: ResourceProvider = DotMarkdownResources()

    /**
     * An open preview draws its diagrams again with the new settings. The pipe is experimental in the Markdown
     * plugin and may be missing: then a preview takes the new settings when it is next opened, from its settings
     * script.
     */
    private fun sendSettings() {
        panel.browserPipe?.send(SETTINGS_MESSAGE, settingsJson(currentMarkdownSettings()))
    }

    override fun dispose() = Unit

    class Provider : MarkdownBrowserPreviewExtension.Provider {
        override fun createBrowserExtension(panel: MarkdownHtmlPanel): MarkdownBrowserPreviewExtension = DotMarkdownExtension(panel)
    }

    companion object {
        /** The message `src/web/markdown/main.ts` listens for on the preview's pipe. */
        const val SETTINGS_MESSAGE = "dot.settings"

        private val FIRST_USE = AtomicBoolean(false)
    }
}
