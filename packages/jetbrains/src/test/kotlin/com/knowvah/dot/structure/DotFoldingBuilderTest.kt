package com.knowvah.dot.structure

import com.intellij.lang.folding.FoldingDescriptor
import com.intellij.lang.folding.LanguageFolding
import com.intellij.testFramework.EditorTestUtil
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.lang.DotLanguage
import com.knowvah.dot.lang.SharedFixtures

/** Folding in the IDE, through the builder `plugin.xml` registers. */
class DotFoldingBuilderTest : BasePlatformTestCase() {
    private fun descriptors(text: String): List<FoldingDescriptor> {
        val file = myFixture.configureByText("fold.dot", text)
        val builder = LanguageFolding.INSTANCE.forLanguage(DotLanguage)
        return LanguageFolding.buildFoldingDescriptors(builder, file, myFixture.editor.document, false).toList()
    }

    fun testEverySharedCaseFoldsTheLinesOfItsFixture() {
        for (case in SharedFixtures.cases("structure")) {
            val found = descriptors(case.text)
            val document = myFixture.editor.document

            val lines = found.map { listOf(document.getLineNumber(it.range.startOffset), document.getLineNumber(it.range.endOffset)) }
            assertEquals(case.name, expectedFolds(case.expected.asJsonObject), lines)
        }
    }

    fun testABlockAListAndACommentFoldWithTheirPlaceholdersAndNoneIsFoldedAtFirst() {
        val text = "digraph {\n  a [\n    color=red\n  ]\n  /* two\n  lines */\n}"

        val found = descriptors(text)

        assertEquals(listOf("{...}", "[...]", "/*...*/"), found.map { it.placeholderText })
        assertEquals(listOf("{\n  a [\n    color=red\n  ]\n  /* two\n  lines */\n}", "[\n    color=red\n  ]", "/* two\n  lines */"), found.map { it.range.substring(text) })
        assertEquals(listOf("body", "attributeList", "blockComment"), found.map { it.element.elementType.toString() })
        val builder = LanguageFolding.INSTANCE.forLanguage(DotLanguage)
        assertEquals(listOf(false, false, false), found.map { builder.isCollapsedByDefault(it.element) })
    }

    fun testABlockOnOneLineHasNoFoldRegion() {
        assertEquals(emptyList<FoldingDescriptor>(), descriptors("digraph { subgraph s { a [color=red] /* c */ } }"))
    }

    fun testABrokenTextFoldsAsFarAsItsBracketsPairUp() {
        val text = "digraph {\n  a [color=red\n  b [shape=box\n  ]\n}"

        val found = descriptors(text)

        assertEquals(listOf("{...}", "[...]"), found.map { it.placeholderText })
        // Every region lies inside the piece of the tree it is given for.
        assertTrue(found.all { it.element.textRange.contains(it.range) })
    }

    fun testTheEditorShowsTheRegionsExpanded() {
        myFixture.configureByText("fold.dot", "digraph {\n  a [\n    color=red\n  ]\n}")

        EditorTestUtil.buildInitialFoldingsInBackground(myFixture.editor)

        val regions = myFixture.editor.foldingModel.allFoldRegions
        assertEquals(listOf("{...}" to true, "[...]" to true), regions.map { it.placeholderText to it.isExpanded })
    }
}
