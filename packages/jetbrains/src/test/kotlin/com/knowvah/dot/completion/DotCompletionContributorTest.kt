package com.knowvah.dot.completion

import com.intellij.codeInsight.CodeInsightSettings
import com.intellij.codeInsight.completion.CompletionContributor
import com.intellij.codeInsight.completion.impl.CamelHumpMatcher
import com.intellij.codeInsight.editorActions.TypedHandlerDelegate
import com.intellij.codeInsight.lookup.LookupElement
import com.intellij.codeInsight.lookup.LookupElementPresentation
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.util.ui.ColorIcon
import com.knowvah.dot.lang.SharedFixtures.CARET
import com.knowvah.dot.lang.DotLanguage
import com.knowvah.dot.lang.SharedFixtures

/** Completion in the IDE, through the contributor `plugin.xml` registers. */
class DotCompletionContributorTest : BasePlatformTestCase() {
    private var autocomplete = true

    override fun setUp() {
        super.setUp()
        // The list is what is compared, so a single item must not be written into the text.
        autocomplete = CodeInsightSettings.getInstance().AUTOCOMPLETE_ON_CODE_COMPLETION
        CodeInsightSettings.getInstance().AUTOCOMPLETE_ON_CODE_COMPLETION = false
    }

    override fun tearDown() {
        try {
            CodeInsightSettings.getInstance().AUTOCOMPLETE_ON_CODE_COMPLETION = autocomplete
        } finally {
            super.tearDown()
        }
    }

    /** The list at the `<caret>` of [source]; empty when no list opens. */
    private fun complete(source: String): List<LookupElement> {
        myFixture.configureByText("c.dot", source.replace(CARET, "<caret>"))
        return myFixture.completeBasic().orEmpty().toList()
    }

    private fun ours(elements: List<LookupElement>): List<DotCompletion> = elements.mapNotNull { it.`object` as? DotCompletion }

    private fun presentation(element: LookupElement) = LookupElementPresentation().also(element::renderElement)

    fun testEverySharedCaseShowsItsLabelsFilteredByTheWordBeingTyped() {
        for (case in SharedFixtures.cases("completion")) {
            val caret = checkNotNull(case.caret)
            val typed = case.text.take(caret).takeLastWhile(Character::isJavaIdentifierPart)
            val labels = case.expected.asJsonObject["labels"].asJsonArray.map { it.asString }
            val shown = complete(case.text.substring(0, caret) + CARET + case.text.substring(caret))

            // The rule gives the whole set for the place; the IDE filters it by the word, as VS Code does.
            val expected = labels.filter { CamelHumpMatcher(typed).prefixMatches(it) }
            assertEquals(case.name, expected.sorted(), ours(shown).map { it.label }.sorted())
            if (labels.isNotEmpty()) assertEquals(case.name, expected.sorted(), shown.map { it.lookupString }.sorted())
        }
    }

    fun testAfterShapeWithBoTypedTheListHoldsTheShapesAndNoAttribute() {
        val shown = complete("digraph { a [shape=bo<caret>] }")

        assertTrue(shown.map { it.lookupString }.containsAll(listOf("box", "box3d")))
        assertEquals(setOf(CompletionKind.VALUE), ours(shown).map { it.kind }.toSet())
        assertEquals(shown.size, ours(shown).size)
    }

    fun testNothingOfOursIsOfferedInACommentOrAnHtmlString() {
        val sources = listOf(
            "digraph { a -> b // sh<caret>\n}",
            "digraph { /* sh<caret> */ a [shape=box] }",
            "# sh<caret>\ndigraph { a [shape=box] }",
            "digraph { a [label=<<b>sh<caret>x</b>>, shape=box] }",
        )

        for (source in sources) assertEquals(source, emptyList<DotCompletion>(), ours(complete(source)))
    }

    fun testAValueInsideQuotesIsOfferedAndReplacesTheWordOnly() {
        val shown = complete("digraph { a [shape=\"bo<caret>\"] }")
        assertTrue(shown.map { it.lookupString }.containsAll(listOf("box", "box3d")))
        assertEquals(shown.size, ours(shown).size)

        myFixture.lookup.currentItem = shown.single { it.lookupString == "box3d" }
        myFixture.type('\n')

        myFixture.checkResult("digraph { a [shape=\"box3d<caret>\"] }")
    }

    fun testANodeNameWithQuotesIsFoundByItsFirstLetters() {
        val shown = complete("digraph { \"two words\" -> tw<caret> }")

        assertEquals(listOf("\"two words\""), shown.map { it.lookupString })
    }

    fun testASingleMatchIsWrittenWhenTheSettingAllowsIt() {
        CodeInsightSettings.getInstance().AUTOCOMPLETE_ON_CODE_COMPLETION = true
        myFixture.configureByText("c.dot", "digraph { a [fixeds<caret>] }")

        myFixture.completeBasic()

        myFixture.checkResult("digraph { a [fixedsize<caret>] }")
    }

    fun testEachKindSaysWhatItIsAndAKeywordIsBold() {
        val body = complete("digraph { a; <caret> }")
        fun typeText(label: String) = presentation(body.first { it.lookupString == label }).typeText

        assertEquals(listOf("keyword", "attribute", "node"), listOf(typeText("subgraph"), typeText("rankdir"), typeText("a")))
        assertTrue(presentation(body.first { it.lookupString == "subgraph" }).isItemTextBold)
        assertFalse(presentation(body.first { it.lookupString == "rankdir" }).isItemTextBold)
        assertEquals("value", presentation(complete("digraph { a [shape=<caret>] }").first()).typeText)
        assertEquals("compass point", presentation(complete("digraph { a:<caret> }").first()).typeText)
    }

    fun testAColourNameShowsItsColour() {
        val red = complete("digraph { a [color=<caret>] }").first { it.lookupString == "red" }
        val dashed = complete("digraph { a [style=<caret>] }").first { it.lookupString == "invis" }

        assertEquals(java.awt.Color(255, 0, 0, 255), (presentation(red).icon as ColorIcon).iconColor)
        assertNull(presentation(dashed).icon)
    }

    fun testTheContributorAndTheTypedHandlerAreRegisteredForDot() {
        myFixture.configureByText("c.dot", "digraph { }")
        val contributors = CompletionContributor.forLanguageHonorDumbness(DotLanguage, project, myFixture.editor)

        assertEquals(1, contributors.count { it is DotCompletionContributor })
        assertEquals(1, TypedHandlerDelegate.EP_NAME.extensionList.count { it is DotCompletionAutoPopup })
    }
}
