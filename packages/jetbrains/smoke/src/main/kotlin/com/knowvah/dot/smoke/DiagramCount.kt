package com.knowvah.dot.smoke

import org.intellij.plugins.markdown.extensions.MarkdownBrowserPreviewExtension
import org.intellij.plugins.markdown.ui.preview.BrowserPipe
import org.intellij.plugins.markdown.ui.preview.MarkdownHtmlPanel
import org.intellij.plugins.markdown.ui.preview.ResourceProvider

private const val COUNT_SCRIPT = "dot-smoke-count.js"
private const val COUNT_MESSAGE = "dot.smoke.diagrams"

// Runs in the Markdown preview's page, beside the plugin's own script: tells how many drawings the page holds, at
// the start and whenever the number changes.
private const val COUNT_SOURCE = """(() => {
  let last = -1;
  setInterval(() => {
    const pipe = window.__IntelliJTools && window.__IntelliJTools.messagePipe;
    const count = document.querySelectorAll('.dot-diagram svg').length;
    if (pipe && count !== last) {
      last = count;
      pipe.post('$COUNT_MESSAGE', String(count));
    }
  }, 100);
})();
"""

/**
 * Asks the IDE's Markdown preview how many `dot` diagrams it has drawn, the way the plugin itself gets into that
 * page: a script of its own, which answers over the preview's message pipe. The run opens one Markdown preview.
 */
class DiagramCount(panel: MarkdownHtmlPanel) : MarkdownBrowserPreviewExtension {
    init {
        panel.browserPipe?.subscribe(
            COUNT_MESSAGE,
            object : BrowserPipe.Handler {
                override fun processMessageReceived(data: String): Boolean {
                    last = data.toIntOrNull()
                    return true
                }
            },
        )
    }

    override val scripts: List<String> get() = listOf(COUNT_SCRIPT)

    override val resourceProvider: ResourceProvider = object : ResourceProvider {
        override fun canProvide(resourceName: String): Boolean = resourceName == COUNT_SCRIPT

        override fun loadResource(resourceName: String): ResourceProvider.Resource? =
            if (resourceName == COUNT_SCRIPT) ResourceProvider.Resource(COUNT_SOURCE.toByteArray(Charsets.UTF_8), "text/javascript") else null
    }

    override fun dispose() = Unit

    class Provider : MarkdownBrowserPreviewExtension.Provider {
        override fun createBrowserExtension(panel: MarkdownHtmlPanel): MarkdownBrowserPreviewExtension = DiagramCount(panel)
    }

    companion object {
        /** The number the page last told. Null until it has. */
        @Volatile
        var last: Int? = null
            private set
    }
}
