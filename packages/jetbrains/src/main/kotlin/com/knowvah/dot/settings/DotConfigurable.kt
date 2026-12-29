// SPDX-License-Identifier: MIT
package com.knowvah.dot.settings

import com.intellij.openapi.options.Configurable
import com.intellij.openapi.options.ConfigurationException
import com.intellij.openapi.ui.ComboBox
import com.intellij.ui.components.JBCheckBox
import com.intellij.ui.components.JBTextField
import com.intellij.ui.dsl.builder.Panel
import com.intellij.ui.dsl.builder.columns
import com.intellij.ui.dsl.builder.panel
import com.knowvah.dot.engine.Engines
import javax.swing.JComponent

// The VS Code extension's descriptions, without their Markdown.
private const val ENGINE_HELP =
    "Default layout engine for previews when a file has no // engine: … directive and no remembered per-file " +
        "selection. A remembered selection (Select Layout Engine) and an in-file directive both override this."
private const val TIMEOUT_HELP =
    "Maximum time (in seconds) to render a .dot/.gv file preview before treating the graph as non-terminating and " +
        "aborting to a timeout message. Rendering runs in a worker thread, so this never freezes the editor: raise " +
        "it for very large graphs."
private const val COLOR_HELP =
    "Remap the diagram's black strokes and text to the editor's foreground color (currentColor) so the diagram " +
        "follows your theme. Off by default: Graphviz renders diagrams on a white background, so black stays " +
        "legible in every theme. With this on, a dark theme's near-white foreground would be nearly invisible on " +
        "that white canvas. Enable it only if you also make the graph background transparent (e.g. " +
        "bgcolor=\"transparent\" in the DOT source)."
private const val TIMEOUT_REFUSED = "Enter the render timeout as a number of seconds, 1 or more."
private const val TIMEOUT_COLUMNS = 6

/** Settings > Tools > DOT. A thin form over [DotSettings]; the rules are in `DotSettings.kt`. */
class DotConfigurable : Configurable {
    internal val engineBox = ComboBox(Engines.BUILTIN.toTypedArray())
    internal val timeoutField = JBTextField()
    internal val colorBox = JBCheckBox("Use the editor's foreground color")

    private val settings get() = DotSettings.getInstance()

    override fun getDisplayName(): String = "DOT"

    override fun createComponent(): JComponent = panel {
        engineRow()
        timeoutRow()
        row { cell(colorBox).comment(COLOR_HELP) }
    }

    private fun Panel.engineRow() = row("Default layout engine:") { cell(engineBox).comment(ENGINE_HELP) }

    private fun Panel.timeoutRow() =
        row("Render timeout (seconds):") { cell(timeoutField).columns(TIMEOUT_COLUMNS).comment(TIMEOUT_HELP) }

    /** What the form holds, or null while the timeout is not a usable number. */
    private fun shown(): DotSettingsValues? {
        val seconds = parseTimeoutSeconds(timeoutField.text) ?: return null
        return DotSettingsValues(engineBox.item, seconds, colorBox.isSelected)
    }

    override fun isModified(): Boolean = shown() != settings.values()

    override fun apply() {
        settings.update(shown() ?: throw ConfigurationException(TIMEOUT_REFUSED))
    }

    override fun reset() {
        val values = settings.values()
        engineBox.item = values.defaultEngine
        timeoutField.text = formatSeconds(values.renderTimeoutSeconds)
        colorBox.isSelected = values.useCurrentColor
    }
}
