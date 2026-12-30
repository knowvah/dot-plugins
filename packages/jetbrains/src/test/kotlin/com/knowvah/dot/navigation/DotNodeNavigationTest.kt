package com.knowvah.dot.navigation

import com.intellij.codeInsight.TargetElementUtil
import com.intellij.codeInsight.highlighting.HighlightUsagesHandler
import com.intellij.ide.DataManager
import com.intellij.lang.LanguageNamesValidation
import com.intellij.lang.LanguageRefactoringSupport
import com.intellij.lang.findUsages.LanguageFindUsages
import com.intellij.openapi.actionSystem.IdeActions
import com.intellij.openapi.command.WriteCommandAction
import com.intellij.openapi.command.undo.UndoManager
import com.intellij.openapi.fileEditor.impl.text.TextEditorProvider
import com.intellij.psi.PsiElement
import com.intellij.psi.search.LocalSearchScope
import com.intellij.psi.search.searches.ReferencesSearch
import com.intellij.psi.util.PsiTreeUtil
import com.intellij.refactoring.rename.RenameUtil
import com.intellij.refactoring.rename.inplace.MemberInplaceRenameHandler
import com.intellij.testFramework.UsefulTestCase
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.testFramework.fixtures.CodeInsightTestUtil
import com.intellij.util.IncorrectOperationException
import com.knowvah.dot.lang.DotLanguage
import com.knowvah.dot.lang.SharedFixtures
import com.knowvah.dot.lang.SharedFixtures.CARET
import com.knowvah.dot.psi.DotNodeId
import com.knowvah.dot.psi.DotSubgraph

/** Go to declaration, find usages, highlight usages and rename for nodes, as the IDE does them at a cursor. */
class DotNodeNavigationTest : BasePlatformTestCase() {
    private fun configure(source: String, name: String = "nodes") {
        myFixture.configureByText("$name.dot", source)
    }

    /** What the IDE takes the cursor to be on: the declaration of a node, or nothing. */
    private fun target(): PsiElement? = TargetElementUtil.findTargetElement(
        myFixture.editor,
        TargetElementUtil.REFERENCED_ELEMENT_ACCEPTED or TargetElementUtil.ELEMENT_NAME_ACCEPTED,
    )

    /** The declaration at the cursor and its usages, as the places of their names in the order of the text. */
    private fun places(): Pair<String, List<Pair<Int, Int>>>? {
        val declaration = target() as DotNodeId? ?: return null
        val name = checkNotNull(declaration.nameIdentifier).textRange
        val usages = myFixture.findUsages(declaration).map { checkNotNull(it.navigationRange) }
        val ranges = (usages.map { it.startOffset to it.endOffset } + (name.startOffset to name.endOffset)).sortedBy { it.first }
        return checkNotNull(declaration.name) to ranges
    }

    private fun found(source: String): String? {
        configure(source)
        return places()?.let { (name, ranges) -> written(name, ranges) }
    }

    // Find usages

    fun testUsagesAtEveryCursorOfTheTypeScriptCasesAreTheOccurrences() {
        assertEquals(OCCURRENCE_CASES.toMap(), OCCURRENCE_CASES.associate { (source) -> source to found(source) })
    }

    fun testTheCursorRuleIsTheOneOfTheContractAlsoWhereTheIdeWouldLookElsewhere() {
        // Between two names that touch, the left one; an HTML name on the left gives nothing.
        assertEquals("a: 10-13", found("digraph { \"a\"<caret>\"b\" }"))
        assertEquals("a: 10-13, 16-17", found("digraph { \"a\"<caret>b; a }"))
        assertNull(found("digraph { <a><caret>b; b }"))
        // Right after a name that ends in a character no Java name has.
        assertEquals("1.: 10-12, 19-21", found("digraph { 1.<caret> -> x; 1. }"))
        assertEquals("a→: 10-12, 14-16", found("digraph { a→; a→<caret> }"))
    }

    fun testUsagesOfEverySharedCaseAreItsOccurrences() {
        val shared = SharedFixtures.cases("nodes")
        assertTrue(shared.size >= 8)

        for (case in shared) {
            configure(case.text.replaceRange(checkNotNull(case.caret), case.caret, CARET), case.name)
            assertEquals(case.name, case.text, myFixture.file.text)
            val expected = case.expected.asJsonObject
            val found = places()

            assertEquals(case.name, expected["name"].takeUnless { it.isJsonNull }?.asString, found?.first)
            assertEquals(
                case.name,
                expected["occurrences"].asJsonArray.map { pair -> pair.asJsonArray.let { it[0].asInt to it[1].asInt } },
                found?.second.orEmpty(),
            )
        }
    }

    fun testASearchInAPartOfTheFileFindsTheUsesInThatPart() {
        configure("digraph { <caret>a -> b; subgraph s { a -> a } a }")
        val declaration = checkNotNull(target())
        val subgraph = checkNotNull(PsiTreeUtil.findChildOfType(myFixture.file, DotSubgraph::class.java))

        val inPart = ReferencesSearch.search(declaration, LocalSearchScope(subgraph)).findAll()

        assertEquals(listOf(31, 36), inPart.map { it.element.textRange.startOffset }.sorted())
        assertEquals(3, ReferencesSearch.search(declaration).findAll().size)
    }

    fun testTheProviderNamesANodeAndTakesNoHtmlName() {
        configure("digraph { \"my node\" -> <b>; <caret>\"my node\" }")
        val provider = LanguageFindUsages.INSTANCE.forLanguage(DotLanguage)
        val declaration = checkNotNull(target())
        val html = PsiTreeUtil.findChildrenOfType(myFixture.file, DotNodeId::class.java).single { it.isHtml }

        assertTrue(provider is DotFindUsagesProvider)
        assertTrue(provider.canFindUsagesFor(declaration))
        assertFalse(provider.canFindUsagesFor(html))
        assertFalse(provider.canFindUsagesFor(myFixture.file))
        assertEquals(listOf("node", "my node", "my node"), listOf(provider.getType(declaration), provider.getDescriptiveName(declaration), provider.getNodeText(declaration, true)))
        assertEquals("", provider.getDescriptiveName(myFixture.file))
        assertNull(provider.getHelpId(declaration))
    }

    // References and go to declaration

    fun testEveryUseButTheFirstHasAReferenceToTheFirst() {
        configure("digraph { a:n -> \"a\":p:s; <h> -> a }")
        val nodes = PsiTreeUtil.findChildrenOfType(myFixture.file, DotNodeId::class.java).toList()
        val (first, second, html, third) = nodes

        assertEquals(listOf("a", "a", "<h>", "a"), nodes.map { it.name })
        assertNull(first.reference)
        assertNull(html.reference)
        assertEquals(listOf(first, first), listOf(second, third).map { it.reference?.resolve() })
        // The reference is the name, without the port and the compass point.
        assertEquals("\"a\"", checkNotNull(second.reference).rangeInElement.substring(second.text))
        assertEquals(10, first.textOffset)
        assertTrue(checkNotNull(third.reference).isReferenceTo(first))
        assertFalse(checkNotNull(third.reference).isReferenceTo(second))
    }

    fun testGoToDeclarationOnALaterUseMovesTheCursorToTheFirst() {
        val sources = listOf(
            "digraph { a -> b; b -> <caret>a }",
            "digraph { a -> b; b -> a<caret> }",
            "digraph { a -> b; b -> \"<caret>a\":n }",
            "digraph { a -> b; subgraph s { \"\" + \"a\"<caret> } }",
        )

        for (source in sources) {
            configure(source)
            myFixture.performEditorAction(IdeActions.ACTION_GOTO_DECLARATION)
            assertEquals(source, 10, myFixture.caretOffset)
        }
    }

    fun testGoToDeclarationOnAPortStaysWhereItIs() {
        configure("digraph { a -> b; b:<caret>a }")

        myFixture.performEditorAction(IdeActions.ACTION_GOTO_DECLARATION)

        assertEquals(20, myFixture.caretOffset)
    }

    fun testHighlightUsagesMarksEveryPlaceOfTheNode() {
        configure("digraph { a -> \"a\"; b -> a<caret>:n; a:a }")

        HighlightUsagesHandler.invoke(project, myFixture.editor, myFixture.file)

        val marked = myFixture.editor.markupModel.allHighlighters.map { it.startOffset to it.endOffset }.sortedBy { it.first }
        assertEquals(listOf(10 to 11, 15 to 18, 25 to 26, 30 to 31), marked)
    }

    // Rename

    private fun renamed(source: String, newName: String): String {
        configure(source)
        val declaration = target() ?: return NOT_A_NODE
        if (!RenameUtil.isValidName(project, declaration, newName)) {
            val kind = if (newName.isEmpty()) "empty-name" else "invalid-name"
            // The name is refused where it is typed, and also where it would be written.
            UsefulTestCase.assertThrows(IncorrectOperationException::class.java) {
                WriteCommandAction.runWriteCommandAction(project) { (declaration as DotNodeId).setName(newName) }
            }
            assertEquals(source.replace(CARET, ""), myFixture.file.text)
            return "$ERROR_PREFIX$kind"
        }
        myFixture.renameElementAtCaret(newName)
        return myFixture.file.text
    }

    fun testEveryRenameOfTheTypeScriptCasesLeavesTheSameText() {
        assertEquals(
            RENAME_CASES.associate { (source, newName, expected) -> (source to newName) to expected },
            RENAME_CASES.associate { (source, newName) -> (source to newName) to renamed(source, newName) },
        )
    }

    fun testARenameOfAToMyNodeWritesTheQuotesItNeeds() {
        assertEquals("digraph { \"my node\" -> \"my node\" }", renamed("digraph { <caret>a -> \"a\" }", "my node"))
        assertEquals("digraph { \"my node\" -> \"my node\" }", renamed("digraph { a -> \"a\"<caret> }", "my node"))
    }

    fun testEverySharedRenameLeavesTheTextOfItsFixture() {
        val shared = SharedFixtures.cases("nodes").filter { it.after != null }
        assertTrue(shared.size >= 4)

        for (case in shared) {
            val source = case.text.replaceRange(checkNotNull(case.caret), case.caret, CARET)
            assertEquals(case.name, case.after, renamed(source, case.expected.asJsonObject["renameTo"].asString))
        }
    }

    fun testARenameIsUndoneInOneStep() {
        configure("digraph { a -> \"a\"; <caret>a }")
        myFixture.renameElementAtCaret("b c")
        assertEquals("digraph { \"b c\" -> \"b c\"; \"b c\" }", myFixture.file.text)

        val manager = UndoManager.getInstance(project)
        val textEditor = TextEditorProvider.getInstance().getTextEditor(myFixture.editor)
        assertEquals("Undo Renaming node a to b c", manager.getUndoActionNameAndDescription(textEditor).second)
        manager.undo(textEditor)

        // The undo changes the document; the tree follows at the next commit.
        assertEquals("digraph { a -> \"a\"; a }", myFixture.editor.document.text)
    }

    fun testARenameTypedInTheEditorWritesTheSameTextAsTheDialog() {
        configure("digraph { a -> \"a\"; a<caret>:n }")
        val handler = MemberInplaceRenameHandler()

        CodeInsightTestUtil.doInlineRename(handler, "my node", myFixture)

        assertEquals("digraph { \"my node\" -> \"my node\"; \"my node\":n }", myFixture.file.text)
    }

    fun testTheIdeOffersTheRenameInTheEditorOnANodeAndOnNothingElse() {
        configure("digraph { a -> \"a\"; a<caret>:n }")
        val context = DataManager.getInstance().getDataContext(myFixture.editor.component)

        assertTrue(MemberInplaceRenameHandler().isAvailableOnDataContext(context))
        assertTrue(LanguageRefactoringSupport.getInstance().forLanguage(DotLanguage) is DotRefactoringSupport)
        assertFalse(DotRefactoringSupport().isMemberInplaceRenameAvailable(myFixture.file, null))
    }

    fun testTheValidatorOfTheLanguageIsOurs() {
        assertTrue(LanguageNamesValidation.INSTANCE.forLanguage(DotLanguage) is DotNamesValidator)
        assertTrue(LanguageNamesValidation.isIdentifier(DotLanguage, "my node", project))
        assertFalse(LanguageNamesValidation.isIdentifier(DotLanguage, "a\\", project))
    }

    // The pieces a rename is made of

    fun testTheFactoryWritesANameWithTheQuotesItNeeds() {
        assertEquals(listOf("a", "\"my node\"", "\"node\"", "\"say \\\"hi\\\"\""), listOf("a", "my node", "node", "say \"hi\"").map { DotElementFactory.id(project, it).text })
        UsefulTestCase.assertThrows(IncorrectOperationException::class.java) { DotElementFactory.id(project, "") }
        UsefulTestCase.assertThrows(IncorrectOperationException::class.java) { DotElementFactory.id(project, "a\\") }
    }

    fun testTheManipulatorWritesOverTheNameAndLeavesThePort() {
        configure("digraph { x -> \"x\":p:n }")
        val use = PsiTreeUtil.findChildrenOfType(myFixture.file, DotNodeId::class.java).last()
        val manipulator = DotIdManipulator()

        assertEquals("\"x\"", manipulator.getRangeInElement(use).substring(use.text))
        WriteCommandAction.runWriteCommandAction(project) { manipulator.handleContentChange(use, "a b") }

        assertEquals("digraph { x -> \"a b\":p:n }", myFixture.file.text)
    }
}
