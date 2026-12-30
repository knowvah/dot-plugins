package com.knowvah.dot.lang

import com.intellij.openapi.options.colors.ColorSettingsPages
import com.intellij.psi.PsiErrorElement
import com.intellij.psi.util.PsiTreeUtil
import com.intellij.testFramework.fixtures.BasePlatformTestCase

/** The page under Settings > Editor > Color Scheme, as `plugin.xml` registers it. */
class DotColorSettingsPageTest : BasePlatformTestCase() {
    private val page = DotColorSettingsPage()

    /** The demo text as the lexer gets it: without the tags that mark what the lexer cannot tell. */
    private fun demoText(): String = page.additionalHighlightingTagToDescriptorMap.keys.fold(page.demoText) { text, tag ->
        text.replace("<$tag>", "").replace("</$tag>", "")
    }

    fun testThePageIsRegisteredOnceUnderTheNameDot() {
        val pages = ColorSettingsPages.getInstance().registeredPages.filterIsInstance<DotColorSettingsPage>()

        assertEquals(listOf("DOT"), pages.map { it.displayName })
        assertSame(DotFileType.icon, page.icon)
        assertTrue(page.highlighter is DotSyntaxHighlighter)
        assertEquals(0, page.colorDescriptors.size)
    }

    fun testThePageListsEveryKeyOnceUnderANameOfItsOwn() {
        val descriptors = page.attributeDescriptors

        assertEquals(DotColors.ALL, descriptors.map { it.key })
        assertEquals(descriptors.size, descriptors.map { it.displayName }.toSet().size)
        assertEquals(
            listOf("Keyword", "Identifier", "Number", "String", "HTML-like label", "Comment", "Operator", "Braces", "Brackets", "Semicolon", "Comma", "Bad character"),
            descriptors.map { it.displayName },
        )
    }

    fun testTheDemoTextLexesWithoutABadCharacterAndShowsEveryKey() {
        val kinds = DotScanner(demoText()).tokens().map { it.kind }

        assertFalse(DotTokenKind.BAD_CHARACTER in kinds)
        val shown = kinds.mapNotNull(DotColors::of).toSet() + page.additionalHighlightingTagToDescriptorMap.values
        assertEquals(DotColors.ALL.toSet(), shown)
    }

    fun testTheDemoTextIsValidDotAndItsTagsAreTheOnesThePageNames() {
        val file = myFixture.configureByText("demo.dot", demoText())
        assertEquals(emptyList<PsiErrorElement>(), PsiTreeUtil.findChildrenOfType(file, PsiErrorElement::class.java).toList())
        assertEquals(mapOf("bad" to DotColors.BAD_CHARACTER), page.additionalHighlightingTagToDescriptorMap)
        assertTrue(page.demoText, Regex("<bad>[^<]+</bad>").containsMatchIn(page.demoText))
    }
}
