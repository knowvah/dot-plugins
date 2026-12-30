package com.knowvah.dot.documentation

import com.intellij.platform.backend.documentation.DocumentationTarget
import com.intellij.platform.backend.documentation.DocumentationTargetProvider
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.lang.SharedFixtures
import com.knowvah.dot.lang.model.DotTable
import com.knowvah.dot.lang.model.factsJson
import com.knowvah.dot.lang.model.hoverHtml

/** Quick documentation in the IDE, asked of the providers `plugin.xml` registers. */
class DotDocumentationProviderTest : BasePlatformTestCase() {
    /** What every registered provider offers at the `<caret>` of [text]. */
    private fun targets(text: String, file: String = "doc.dot"): List<DocumentationTarget> {
        val psiFile = myFixture.configureByText(file, text)
        return DocumentationTargetProvider.EP_NAME.extensionList.flatMap { it.documentationTargets(psiFile, myFixture.caretOffset) }
    }

    private fun ours(text: String): DotDocumentationTarget? = targets(text).filterIsInstance<DotDocumentationTarget>().singleOrNull()

    fun testEverySharedCaseShowsItsFactsAndItsLinkOrNothing() {
        for (case in SharedFixtures.cases("hover")) {
            val caret = checkNotNull(case.caret)
            val target = ours(case.text.substring(0, caret) + "<caret>" + case.text.substring(caret))

            if (case.expected.isJsonNull) {
                assertNull(case.name, target)
                continue
            }
            val facts = checkNotNull(target) { case.name }.facts
            assertEquals(case.name, case.expected, factsJson(facts))
            assertEquals(case.name, hoverHtml(facts, "en"), target.html)
            assertTrue(case.name, target.html.contains("<a href=\"${facts.url}\">Documentation</a>"))
        }
    }

    fun testThePopupOfAnAttributeHasItsNameItsFactsAndItsLink() {
        val target = checkNotNull(ours("digraph { rank<caret>dir=LR }"))

        assertEquals("rankdir", target.computePresentation().presentableText)
        assertTrue(target.html, target.html.contains("<code>rankdir</code>") && target.html.contains("TB, LR, BT, RL"))
        assertNotNull(target.computeDocumentation())
        assertSame(target, target.createPointer().dereference())
    }

    fun testTheLinkIsInTheLanguageOfTheIdeWhenTheDocsHaveIt() {
        val rankdir = checkNotNull(DotTable.shared.attribute("rankdir"))

        assertEquals("en", ideLanguage().take(2))
        assertTrue(DotDocumentationTarget(rankdir, "pt-BR").html.contains("https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir"))
        assertTrue(DotDocumentationTarget(rankdir, "el").html.contains("\"https://dot-engine.knowvah.com/docs/direction#rankdir\""))
    }

    fun testNothingIsShownOnAValueANodeAnUnknownAttributeOrInAnotherFile() {
        assertNull(ours("digraph { rankdir=L<caret>R }"))
        assertNull(ours("digraph { a<caret> -> b }"))
        assertNull(ours("digraph { a [colo<caret>ur=red] }"))
        assertEquals(emptyList<DocumentationTarget>(), targets("digraph { rank<caret>dir=LR }", "doc.txt").filterIsInstance<DotDocumentationTarget>())
    }

    fun testTheProviderIsRegisteredOnce() {
        assertEquals(1, DocumentationTargetProvider.EP_NAME.extensionList.count { it is DotDocumentationProvider })
    }
}
