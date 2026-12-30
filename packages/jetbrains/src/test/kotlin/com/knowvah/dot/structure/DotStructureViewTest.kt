package com.knowvah.dot.structure

import com.intellij.icons.AllIcons
import com.intellij.ide.structureView.StructureViewModel
import com.intellij.ide.structureView.StructureViewTreeElement
import com.intellij.ide.structureView.TreeBasedStructureViewBuilder
import com.intellij.lang.LanguageStructureViewBuilder
import com.intellij.openapi.util.Disposer
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.lang.SharedFixtures
import com.knowvah.dot.psi.DotSubgraph

/** The structure view of a DOT file, through the factory `plugin.xml` registers. */
class DotStructureViewTest : BasePlatformTestCase() {
    /** The model of the structure view of [text]; it is disposed with the test. */
    private fun model(text: String, file: String = "structure.dot"): StructureViewModel {
        val psiFile = myFixture.configureByText(file, text)
        val builder = LanguageStructureViewBuilder.getInstance().getStructureViewBuilder(psiFile) as TreeBasedStructureViewBuilder
        return builder.createStructureViewModel(myFixture.editor).also { Disposer.register(testRootDisposable, it) }
    }

    private fun children(element: StructureViewTreeElement): List<DotStructureElement> = element.children.map { it as DotStructureElement }

    /** The tree under [element] as outline entries, built from what the view shows. */
    private fun shown(element: StructureViewTreeElement): List<OutlineEntry> = children(element).map { child ->
        val entry = checkNotNull(child.entry)
        assertEquals(entry.name.ifEmpty { "\"\"" }, child.presentation.presentableText)
        entry.copy(children = shown(child))
    }

    private fun find(element: StructureViewTreeElement, name: String): DotStructureElement =
        checkNotNull(findOrNull(element, name)) { "No entry $name" }

    private fun findOrNull(element: StructureViewTreeElement, name: String): DotStructureElement? {
        for (child in children(element)) {
            if (child.entry?.name == name) return child
            findOrNull(child, name)?.let { return it }
        }
        return null
    }

    fun testEverySharedCaseShowsTheTreeOfItsOutline() {
        for (case in SharedFixtures.cases("structure")) {
            val model = model(case.text, "${case.name}.dot")
            // The fixture counts offsets in the text as written; a file in the IDE has "\n" line ends only.
            if (myFixture.file.text != case.text) continue

            assertEquals(case.name, expectedOutline(case.expected.asJsonObject), shown(model.root))
        }
    }

    fun testTheRootIsTheFileAndTheGraphIsUnderIt() {
        val model = model("digraph G { a }")

        assertSame(myFixture.file, model.root.value)
        assertEquals("structure.dot", model.root.presentation.presentableText)
        assertEquals(listOf("G"), children(model.root).map { it.presentation.presentableText })
    }

    fun testAFileWithASyntaxErrorInTheMiddleStillListsWhatParsed() {
        val model = model("digraph {\n  subgraph cluster_a {\n    a [color=red\n    b -> c\n  }\n  d -> ;\n  subgraph s {\n    e\n  }\n}\n")

        val names = shown(model.root).single().children.map { it.name }

        assertEquals(listOf("cluster_a", "d", "s"), names)
        assertEquals(listOf("a", "b", "c"), find(model.root, "cluster_a").let(::children).map { it.entry?.name })
    }

    fun testSelectingAnEntryMovesTheCursorToItsName() {
        val model = model("digraph G {\n  subgraph cluster_a { x }\n  \"two words\" -> y\n}")

        for (name in listOf("cluster_a", "two words", "x", "G")) {
            val element = find(model.root, name)
            assertTrue(name, element.canNavigate())
            element.navigate(true)
            assertEquals(name, checkNotNull(element.entry).start, myFixture.caretOffset)
        }
    }

    fun testEachKindHasItsIconAndOnlyANodeIsALeaf() {
        val model = model("digraph G { subgraph cluster_a { x } subgraph s { y } }") as StructureViewModel.ElementInfoProvider
        val root = (model as StructureViewModel).root
        fun icon(name: String) = find(root, name).presentation.getIcon(false)

        assertEquals(
            listOf(AllIcons.FileTypes.Diagram, AllIcons.Nodes.Package, AllIcons.Nodes.Folder, AllIcons.Nodes.Tag),
            listOf(icon("G"), icon("cluster_a"), icon("s"), icon("x")),
        )
        assertEquals(listOf(true, false, false), listOf("x", "s", "G").map { model.isAlwaysLeaf(find(root, it)) })
        assertFalse(model.isAlwaysShowsPlus(find(root, "G")))
    }

    fun testTheEntryOfTheCursorIsTheBlockOrTheNodeItIsIn() {
        val model = model("digraph G { subgraph cluster_a { x <caret>-> y } }")

        val current = model.currentEditorElement

        assertTrue(current is DotSubgraph)
        assertSame(find(model.root, "cluster_a").value, current)
    }

    fun testTheEntryOfTheCursorOnANodeIsTheNodeWhereItIsListedAndItsBlockElsewhere() {
        val model = model("digraph G { xx; subgraph s { x<caret>x [color=red] } }")

        // Listed under G, where it is first written; this is its second place.
        assertSame(find(model.root, "s").value, model.currentEditorElement)

        myFixture.editor.caretModel.moveToOffset(13)
        assertSame(find(model.root, "xx").value, model.currentEditorElement)
    }

    fun testANameThatIsEmptyIsShownAsTwoQuotes() {
        val model = model("digraph \"\" { \"\" }")

        assertEquals(listOf("\"\""), children(model.root).map { it.presentation.presentableText })
        assertEquals(listOf(""), children(model.root).map { it.entry?.name })
    }

    fun testEntriesCanBeSortedByName() {
        val model = model("digraph G { b; a }")

        assertEquals(listOf("ALPHA_COMPARATOR"), model.sorters.map { it.name })
        assertEquals(listOf("b", "a"), find(model.root, "G").let(::children).map { it.alphaSortKey })
    }

    fun testAnotherLanguageHasNoStructureViewOfOurs() {
        val file = myFixture.configureByText("plain.txt", "digraph G { a }")

        assertNull(DotStructureViewFactory().getStructureViewBuilder(file))
    }
}
