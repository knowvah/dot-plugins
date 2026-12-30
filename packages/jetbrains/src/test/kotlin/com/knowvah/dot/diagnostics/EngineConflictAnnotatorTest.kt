package com.knowvah.dot.diagnostics

import com.intellij.codeInsight.daemon.impl.DaemonCodeAnalyzerEx
import com.intellij.codeInsight.daemon.impl.HighlightInfo
import com.intellij.lang.annotation.HighlightSeverity
import com.intellij.openapi.application.runWriteAction
import com.intellij.openapi.fileTypes.FileTypeManager
import com.intellij.openapi.project.DumbService
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.engine.EngineOverrides
import com.knowvah.dot.lang.DotFileType
import com.knowvah.dot.lang.DotLanguage

private const val TEXT = "// engine: neato\ndigraph { a -> b }"

/** The annotator as `plugin.xml` registers it, run by the IDE's own analysis. */
class EngineConflictAnnotatorTest : BasePlatformTestCase() {
    override fun tearDown() {
        try {
            EngineOverrides.getInstance(project).loadState(EngineOverrides.State())
        } finally {
            super.tearDown()
        }
    }

    private fun open(name: String = "a.dot", text: String = TEXT): VirtualFile = myFixture.configureByText(name, text).virtualFile

    private fun remember(file: VirtualFile, engine: String) = EngineOverrides.getInstance(project).set(file.url, engine)

    private fun warnings(): List<HighlightInfo> = myFixture.doHighlighting(HighlightSeverity.WARNING)

    fun testARememberedEngineThatOverridesTheDirectiveGivesOneWarningOnTheDirective() {
        remember(open(), "fdp")

        val found = warnings()

        assertEquals(1, found.size)
        assertEquals(HighlightSeverity.WARNING, found[0].severity)
        assertEquals("engine: neato", myFixture.editor.document.text.substring(found[0].startOffset, found[0].endOffset))
        assertEquals(conflictMessage("neato", "fdp"), found[0].description)
    }

    /** A fix is offered where the caret is on its warning. */
    fun testTheFixClearsTheMemoryAndTheWarningGoes() {
        val file = open(text = "// eng<caret>ine: neato\ndigraph { a -> b }")
        remember(file, "fdp")
        assertEquals(1, warnings().size)

        myFixture.launchAction(myFixture.findSingleIntention("Clear remembered engine override"))

        assertNull(EngineChoice.remembered(project, file))
        assertEquals("the preview draws with the file's own engine again", "neato", EngineChoice.chosen(project, file, TEXT))
        assertEquals(emptyList<HighlightInfo>(), warnings())
        assertEquals("the fix changes no text", TEXT, myFixture.editor.document.text)
    }

    fun testAPickThatOverridesTheDirectiveBringsTheWarningAndAPickOfTheDirectiveTakesItAway() {
        val file = open()
        assertEquals(emptyList<HighlightInfo>(), warnings())

        EngineChoice.pick(project, file, TEXT, "circo")
        assertEquals(listOf(conflictMessage("neato", "circo")), warnings().map { it.description })

        EngineChoice.pick(project, file, TEXT, "neato")
        assertEquals(emptyList<HighlightInfo>(), warnings())
    }

    /** Else the warning would stay, or stay away, until the next keystroke. */
    fun testAPickOrAClearHasTheFileLookedAtAgain() {
        val file = open()
        val analyser = DaemonCodeAnalyzerEx.getInstanceEx(project)
        warnings()
        assertTrue(analyser.isErrorAnalyzingFinished(myFixture.file))

        EngineChoice.pick(project, file, TEXT, "circo")
        assertFalse(analyser.isErrorAnalyzingFinished(myFixture.file))

        warnings()
        assertTrue(analyser.isErrorAnalyzingFinished(myFixture.file))
        EngineChoice.clear(project, file)
        assertFalse(analyser.isErrorAnalyzingFinished(myFixture.file))
    }

    /**
     * The IDE leaves out an annotator or a fix that is not marked as needing no index while it indexes, and always
     * for a file it does not index, such as one opened from outside the project
     * (`DumbService.isUsableInCurrentContext`). Seen in a real IDE: the warning never came back. This is the IDE's
     * own test for the mark; the fixture cannot analyse a file while it pretends to index.
     */
    fun testTheWarningNeedsNoIndex() {
        assertTrue(DumbService.isDumbAware(EngineConflictAnnotator()))
        assertTrue(DumbService.isDumbAware(ClearEngineOverrideFix(open())))
    }

    fun testNoMemoryNoWarning() {
        open()

        assertEquals(emptyList<HighlightInfo>(), warnings())
    }

    fun testAMemoryEqualToTheDirectiveGivesNoWarning() {
        remember(open(), "neato")

        assertEquals(emptyList<HighlightInfo>(), warnings())
    }

    fun testAMemoryForAFileWithNoDirectiveGivesNoWarning() {
        remember(open("b.gv", "graph { a -- b }"), "fdp")

        assertEquals(emptyList<HighlightInfo>(), warnings())
    }

    /** A user can give the DOT file type to files of any name; the preview knows a DOT file by its name alone. */
    fun testAFileOfTheDotLanguageThatIsNotNamedDotGetsNothing() {
        val pattern = "*.graph"
        runWriteAction { FileTypeManager.getInstance().associatePattern(DotFileType, pattern) }
        try {
            val psi = myFixture.configureByText("a.graph", TEXT)
            assertEquals(DotLanguage, psi.language)
            remember(psi.virtualFile, "fdp")

            assertEquals(emptyList<HighlightInfo>(), warnings())
        } finally {
            runWriteAction { FileTypeManager.getInstance().removeAssociatedExtension(DotFileType, "graph") }
        }
    }

    fun testAFileThatIsNotDotGetsNothing() {
        remember(myFixture.configureByText("a.txt", TEXT).virtualFile, "fdp")

        assertEquals(emptyList<HighlightInfo>(), warnings())
    }

    fun testTheFixIsNotOfferedWhereThereIsNoWarning() {
        open(text = "// eng<caret>ine: neato\ndigraph { a -> b }")

        assertEquals(emptyList<String>(), myFixture.availableIntentions.map { it.text }.filter { it == ClearEngineOverrideFix.NAME })
    }
}
