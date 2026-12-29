package com.knowvah.dot.preview

import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.util.ui.JBUI
import com.intellij.util.ui.NamedColorUtil

class CurrentThemeTest : BasePlatformTestCase() {
    fun testThePagesColoursAndFontAreTheEditorsOwn() {
        val scheme = EditorColorsManager.getInstance().globalScheme

        val theme = currentTheme()

        assertEquals(scheme.defaultForeground, theme.foreground)
        assertEquals(scheme.defaultBackground, theme.background)
        assertEquals(scheme.editorFontName, theme.fontFamily)
    }

    fun testThePagesErrorColoursAreTheIdesOwn() {
        val theme = currentTheme()

        assertEquals(NamedColorUtil.getErrorForeground(), theme.error)
        assertEquals(JBUI.CurrentTheme.Validator.errorBackgroundColor(), theme.errorBackground)
        assertEquals(JBUI.CurrentTheme.Validator.errorBorderColor(), theme.errorBorder)
    }

    fun testTheThemeMessageCarriesTheEditorsFont() {
        val font = EditorColorsManager.getInstance().globalScheme.editorFontName

        val colors = themeMessage(currentTheme()).getAsJsonObject("colors")

        assertEquals(cssFontFamily(font), colors.get("fontFamily").asString)
    }
}
