package com.knowvah.dot.actions

import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.actionSystem.DefaultActionGroup
import com.intellij.openapi.actionSystem.IdeActions
import com.intellij.openapi.actionSystem.impl.SimpleDataContext
import com.intellij.openapi.fileEditor.TextEditorWithPreview.Layout
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.TestActionEvent
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.engine.EngineChoiceListener
import com.knowvah.dot.engine.EngineOverrides
import com.knowvah.dot.engine.Engines

private const val ACTION_ID = "com.knowvah.dot.SelectEngine"

class SelectEngineActionTest : BasePlatformTestCase() {
    override fun tearDown() {
        try {
            EngineOverrides.getInstance(project).loadState(EngineOverrides.State())
        } finally {
            super.tearDown()
        }
    }

    private fun fileNamed(name: String, text: String = "// engine: neato\ndigraph { a -> b }"): VirtualFile =
        myFixture.configureByText(name, text).virtualFile

    private fun updated(action: SelectEngineAction, file: VirtualFile?, withProject: Boolean = true): AnActionEvent {
        val context = SimpleDataContext.builder()
        if (withProject) context.add(CommonDataKeys.PROJECT, project)
        if (file != null) context.add(CommonDataKeys.VIRTUAL_FILE, file)
        return TestActionEvent.createTestEvent(action, context.build()).also(action::update)
    }

    private fun registered() = ActionManager.getInstance().getAction(ACTION_ID) as SelectEngineAction

    fun testTheListHasTheElevenEnginesInVsCodesOrderWithTheCurrentOneMarked() {
        val items = engineItems("neato")

        assertEquals(
            listOf("dot", "neato", "fdp", "sfdp", "circo", "twopi", "osage", "patchwork", "nop", "nop1", "nop2"),
            items.map { it.engine },
        )
        assertEquals(Engines.BUILTIN, items.map { it.engine })
        assertEquals(listOf("neato"), items.filter { it.current }.map { it.engine })
    }

    fun testTheWordsOfTheList() {
        assertEquals("Select Layout Engine", SelectEngineAction.TITLE)
        assertEquals("Layout engine for a.dot", engineHint("a.dot"))
        assertEquals("current", SelectEngineAction.CURRENT)
    }

    fun testTheToolbarButtonReadsTheEngineInUse() {
        val file = fileNamed("a.dot")
        val button = SelectEngineAction(file)

        val event = updated(button, null)

        assertEquals("Engine: neato", event.presentation.text)
        assertTrue(event.presentation.isEnabledAndVisible)
    }

    fun testTheToolbarButtonFollowsAPick() {
        val file = fileNamed("a.dot")
        val button = SelectEngineAction(file)

        button.choose(project, file, "circo")

        assertEquals("Engine: circo", updated(button, null).presentation.text)
    }

    fun testTheToolbarButtonShowsTheSettingWhenTheFileNamesNoEngine() {
        val button = SelectEngineAction(fileNamed("plain.gv", "graph { a -- b }"))

        assertEquals("Engine: dot", updated(button, null).presentation.text)
    }

    fun testInAMenuItKeepsItsName() {
        val event = updated(registered(), fileNamed("a.dot"))

        assertEquals("Select Layout Engine", event.presentation.text)
        assertTrue(event.presentation.isEnabledAndVisible)
    }

    fun testForAFileThatIsNotDotItIsDisabledAndHidden() {
        val event = updated(registered(), fileNamed("a.txt"))

        assertFalse(event.presentation.isEnabled)
        assertFalse(event.presentation.isVisible)
    }

    fun testWithNoFileOrNoProjectItIsDisabledAndHidden() {
        assertFalse(updated(registered(), null).presentation.isEnabledAndVisible)
        assertFalse(updated(registered(), fileNamed("a.dot"), withProject = false).presentation.isVisible)
    }

    fun testAPickThatDiffersFromTheFilesOwnEngineIsRemembered() {
        val file = fileNamed("a.dot")
        val changed = mutableListOf<VirtualFile>()
        project.messageBus.connect(testRootDisposable).subscribe(EngineChoice.CHANGED, EngineChoiceListener(changed::add))

        registered().choose(project, file, "fdp")

        assertEquals("fdp", EngineChoice.remembered(project, file))
        assertEquals(listOf(file), changed)
    }

    fun testAPickEqualToTheFilesOwnEngineClearsTheMemory() {
        val file = fileNamed("a.dot")
        registered().choose(project, file, "fdp")

        registered().choose(project, file, "neato")

        assertNull(EngineChoice.remembered(project, file))
    }

    fun testAPickEqualToTheSettingClearsTheMemoryOfAFileThatNamesNoEngine() {
        val file = fileNamed("plain.gv", "graph { a -- b }")
        registered().choose(project, file, "fdp")

        registered().choose(project, file, "dot")

        assertNull(EngineChoice.remembered(project, file))
    }

    fun testItIsInTheEditorsContextMenu() {
        val menu = ActionManager.getInstance().getAction(IdeActions.GROUP_EDITOR_POPUP) as DefaultActionGroup

        assertTrue(menu.getChildren(ActionManager.getInstance()).any { it is SelectEngineAction })
    }

    fun testAPickBringsAHiddenPreviewBack() {
        assertEquals(Layout.SHOW_EDITOR_AND_PREVIEW, layoutAfterPick(Layout.SHOW_EDITOR))
        assertEquals(Layout.SHOW_EDITOR_AND_PREVIEW, layoutAfterPick(Layout.SHOW_EDITOR_AND_PREVIEW))
        assertEquals(Layout.SHOW_PREVIEW, layoutAfterPick(Layout.SHOW_PREVIEW))
    }
}
