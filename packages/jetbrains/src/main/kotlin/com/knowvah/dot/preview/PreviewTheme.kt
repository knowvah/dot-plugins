// SPDX-License-Identifier: MIT
/** The IDE's colours for the preview page, as CSS values in a `theme` message. */
package com.knowvah.dot.preview

import com.google.gson.JsonObject
import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.util.ui.JBUI
import com.intellij.util.ui.NamedColorUtil
import java.awt.Color
import java.util.Locale

private const val OPAQUE = 255

/** What the VS Code extension takes from `--vscode-editor-*`, `--vscode-inputValidation-*` and `--vscode-errorForeground`. */
data class ThemeColors(
    val foreground: Color,
    val background: Color,
    val error: Color,
    val errorBackground: Color,
    val errorBorder: Color,
    val fontFamily: String,
)

fun cssColor(color: Color): String {
    if (color.alpha == OPAQUE) return String.format(Locale.ROOT, "#%02x%02x%02x", color.red, color.green, color.blue)
    // Three decimals, without trailing zeros: 26 of 255 is 0.102.
    val alpha = String.format(Locale.ROOT, "%.3f", color.alpha / OPAQUE.toDouble()).trimEnd('0').trimEnd('.')
    return "rgba(${color.red}, ${color.green}, ${color.blue}, $alpha)"
}

/** The font as a quoted CSS family name, with any monospace font behind it. A name cannot leave its quotes. */
fun cssFontFamily(name: String): String {
    val safe = name.replace(Regex("[\\p{Cntrl}]"), " ").replace("\\", "\\\\").replace("\"", "\\\"")
    return "\"$safe\", monospace"
}

/** The `theme` message of `plans/dot-jetbrains/protocol.md`. Pure. */
fun themeMessage(colors: ThemeColors): JsonObject {
    val values = JsonObject().apply {
        addProperty("foreground", cssColor(colors.foreground))
        addProperty("background", cssColor(colors.background))
        addProperty("error", cssColor(colors.error))
        addProperty("errorBackground", cssColor(colors.errorBackground))
        addProperty("errorBorder", cssColor(colors.errorBorder))
        addProperty("fontFamily", cssFontFamily(colors.fontFamily))
    }
    return JsonObject().apply {
        addProperty("type", "theme")
        add("colors", values)
    }
}

/** The editor's colours and font, and the IDE's error colours, as they are now. */
fun currentTheme(): ThemeColors {
    val scheme = EditorColorsManager.getInstance().globalScheme
    return ThemeColors(
        foreground = scheme.defaultForeground,
        background = scheme.defaultBackground,
        error = NamedColorUtil.getErrorForeground(),
        errorBackground = JBUI.CurrentTheme.Validator.errorBackgroundColor(),
        errorBorder = JBUI.CurrentTheme.Validator.errorBorderColor(),
        fontFamily = scheme.editorFontName,
    )
}
