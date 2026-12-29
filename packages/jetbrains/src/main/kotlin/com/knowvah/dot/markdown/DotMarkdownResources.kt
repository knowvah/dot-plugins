// SPDX-License-Identifier: MIT
package com.knowvah.dot.markdown

import com.google.gson.Gson
import com.google.gson.JsonObject
import com.knowvah.dot.settings.DotSettings
import org.intellij.plugins.markdown.ui.preview.ResourceProvider

/** The two settings a `dot` code block in a Markdown file is drawn by. */
data class MarkdownSettings(val defaultEngine: String, val useCurrentColor: Boolean)

/** The settings in use now. The engine is one of the engine's own names, whatever is stored. */
fun currentMarkdownSettings(): MarkdownSettings =
    DotSettings.getInstance().let { MarkdownSettings(it.defaultEngine(), it.useCurrentColor) }

// Gson's own writer escapes `<`, `>`, `&`, `=`, `'`, U+2028 and U+2029, so the text can stand in a script.
private val GSON = Gson()

/** What the script in the preview reads as its settings: `readSettings` in `src/web/markdown/bridge.ts`. */
fun settingsJson(settings: MarkdownSettings): String =
    GSON.toJson(
        JsonObject().apply {
            addProperty("defaultEngine", settings.defaultEngine)
            addProperty("useCurrentColor", settings.useCurrentColor)
        },
    )

/** The script that hands the settings to the page before `markdown.js` runs. Served as a file, so nothing is inline. */
fun settingsScript(settings: MarkdownSettings): String = "window.dotMarkdownSettings = ${settingsJson(settings)};"

/**
 * What this plugin serves into the IDE's Markdown preview: the script that draws `dot` code blocks, its styles,
 * and its settings as a script made when asked for.
 *
 * Every extension of the preview is asked for every resource, so the names carry `dot-` and anything else is
 * declined, never answered with an error. The names also go into the preview's content policy.
 */
class DotMarkdownResources(private val settings: () -> MarkdownSettings = ::currentMarkdownSettings) : ResourceProvider {
    override fun canProvide(resourceName: String): Boolean = resourceName == SETTINGS_SCRIPT || resourceName in FILES

    override fun loadResource(resourceName: String): ResourceProvider.Resource? {
        if (resourceName == SETTINGS_SCRIPT) {
            return ResourceProvider.Resource(settingsScript(settings()).toByteArray(Charsets.UTF_8), JAVASCRIPT)
        }
        // Only a name of the table reaches the classpath, with the path the table gives it.
        val file = FILES[resourceName] ?: return null
        return ResourceProvider.loadInternalResource(DotMarkdownResources::class.java, file.path, file.type)
    }

    private class BuiltFile(val path: String, val type: String)

    companion object {
        const val SETTINGS_SCRIPT = "dot-markdown-settings.js"
        const val SCRIPT = "dot-markdown.js"
        const val STYLESHEET = "dot-markdown.css"
        private const val JAVASCRIPT = "text/javascript"

        /** In this order: the script reads the settings as it starts. */
        val SCRIPTS: List<String> = listOf(SETTINGS_SCRIPT, SCRIPT)
        val STYLES: List<String> = listOf(STYLESHEET)

        /** Where `esbuild.config.mjs` puts each file in the jar. */
        private val FILES: Map<String, BuiltFile> = mapOf(
            SCRIPT to BuiltFile("/web/markdown.js", JAVASCRIPT),
            STYLESHEET to BuiltFile("/web/dot-markdown.css", "text/css"),
        )
    }
}
