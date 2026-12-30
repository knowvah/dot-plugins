package com.knowvah.dot.lang

import com.intellij.openapi.application.WriteAction
import com.intellij.openapi.command.undo.UndoManager
import com.intellij.openapi.editor.ElementColorProvider
import com.intellij.openapi.fileEditor.TextEditor
import com.intellij.openapi.fileEditor.impl.text.TextEditorProvider
import com.intellij.psi.PsiElement
import com.intellij.psi.util.PsiTreeUtil
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.util.ui.ColorIcon
import java.awt.Color

/** The colour swatches in the gutter and the colour a picker writes back, through the provider `plugin.xml` registers. */
class DotColorProviderTest : BasePlatformTestCase() {
    private val provider: ElementColorProvider
        get() = ElementColorProvider.EP_NAME.extensionList.single { it is DotColorProvider }

    private fun leaves(file: PsiElement): List<PsiElement> =
        PsiTreeUtil.collectElements(file) { it.firstChild == null }.toList()

    /** The colour of every leaf of [text] that has one, by the start of the leaf. */
    private fun colours(text: String): Map<Int, Color> {
        val file = myFixture.configureByText("colors.dot", text)
        return leaves(file).mapNotNull { leaf -> provider.getColorFrom(leaf)?.let { leaf.textRange.startOffset to it } }.toMap()
    }

    private fun leafAt(offset: Int): PsiElement = checkNotNull(myFixture.file.findElementAt(offset))

    private fun pick(element: PsiElement, color: Color) = WriteAction.run<RuntimeException> { provider.setColorTo(element, color) }

    private fun undo() {
        val editor: TextEditor = TextEditorProvider.getInstance().getTextEditor(myFixture.editor)
        UndoManager.getInstance(project).undo(editor)
    }

    fun testEveryLeafOfASharedCaseWithOneColourHasThatColour() {
        var single = 0
        for (case in SharedFixtures.cases("colors")) {
            val file = myFixture.configureByText("${case.name}.dot", case.text)
            // The fixture counts offsets in the text as written; a file in the IDE has "\n" line ends only.
            if (file.text != case.text) continue
            val entries = case.expected.asJsonArray.map { it.asJsonObject }
            val byLeaf = entries.groupBy { leafAt(it["start"].asInt).textRange.startOffset }
            val expected = byLeaf.filterValues { it.size == 1 }.mapValues { (_, one) ->
                val (red, green, blue, alpha) = one.single()["rgba"].asJsonArray.map { it.asInt }
                Color(red, green, blue, alpha)
            }
            single += expected.size

            assertEquals(case.name, expected, colours(case.text))
        }
        assertTrue(single >= 20)
    }

    fun testAListOfSeveralColoursHasNoSwatchAndASingleColourInQuotesHasOne() {
        assertEquals(emptyMap<Int, Color>(), colours("digraph { a [color=\"red:blue\"] }"))
        assertEquals(mapOf(19 to Color(255, 0, 0, 128)), colours("digraph { a [color=\"#ff000080\"] }"))
        assertEquals(mapOf(19 to Color(0, 0, 255, 255)), colours("digraph { a [color=\" blue ;0.5\"] }"))
    }

    fun testOnlyTheLeafOfTheValueAnswers() {
        val file = myFixture.configureByText("colors.dot", "digraph { red [color=red, label=red] }")

        val answering = PsiTreeUtil.collectElements(file) { provider.getColorFrom(it) != null }.map { it.textRange.startOffset to it.text }

        assertEquals(listOf(21 to "red"), answering)
    }

    fun testTheGutterShowsASwatchForEachColour() {
        myFixture.configureByText("colors.dot", "digraph {\n  a [color=red]\n  b [fillcolor=\"#00ff00\"]\n  c [label=red]\n}")

        val icons = myFixture.findAllGutters().map { it.icon }.filterIsInstance<ColorIcon>()

        assertEquals(listOf(Color(255, 0, 0, 255), Color(0, 255, 0, 255)), icons.map { it.iconColor })
    }

    fun testAPickedColourIsWrittenInQuotesAndOneUndoRestoresTheText() {
        myFixture.configureByText("colors.dot", "digraph { a [color=red] }")

        pick(leafAt(19), Color(255, 0, 0, 128))
        myFixture.checkResult("digraph { a [color=\"#ff000080\"] }")

        undo()
        myFixture.checkResult("digraph { a [color=red] }")
    }

    fun testAColourInsideQuotesKeepsItsQuotesAndItsWeight() {
        myFixture.configureByText("colors.dot", "digraph { a [color=\" red ;0.5\"] }")

        pick(leafAt(19), Color(0, 128, 255))

        myFixture.checkResult("digraph { a [color=\" #0080ff ;0.5\"] }")
    }

    fun testPickingAgainOnTheSameSwatchReplacesTheColourWrittenBeforeAndUndoesAsOne() {
        myFixture.configureByText("colors.dot", "digraph { a [color=red] b [color=blue] }")
        val swatch = leafAt(19)

        pick(swatch, Color(1, 2, 3))
        pick(swatch, Color(4, 5, 6, 7))
        pick(swatch, Color(255, 255, 255))
        myFixture.checkResult("digraph { a [color=\"#ffffff\"] b [color=blue] }")

        undo()
        myFixture.checkResult("digraph { a [color=red] b [color=blue] }")
    }

    fun testALeafWithoutAColourIsLeftAsItIs() {
        myFixture.configureByText("colors.dot", "digraph { a [label=red] }")

        pick(leafAt(19), Color(1, 2, 3))

        myFixture.checkResult("digraph { a [label=red] }")
    }
}
