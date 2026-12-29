package com.knowvah.dot.actions

import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.AnAction
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.actionSystem.DefaultActionGroup
import com.intellij.openapi.actionSystem.IdeActions
import com.intellij.openapi.actionSystem.impl.SimpleDataContext
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.FileEditorManagerTestCase
import com.intellij.testFramework.TestActionEvent
import com.knowvah.dot.explorer.ExplorerVirtualFile
import com.knowvah.dot.preview.splitToolbarActions

private const val ACTION_ID = "com.knowvah.dot.OpenInExplorer"

/** With the IDE's real editor manager, so a tab really opens. */
class OpenInExplorerActionTest : FileEditorManagerTestCase() {
    private fun explorerTabs() = manager!!.openFiles.filterIsInstance<ExplorerVirtualFile>()

    private fun fileNamed(name: String): VirtualFile = myFixture.addFileToProject(name, "digraph { a -> b }").virtualFile

    private fun registered() = ActionManager.getInstance().getAction(ACTION_ID) as OpenInExplorerAction

    private fun event(action: AnAction, file: VirtualFile?, withProject: Boolean = true): AnActionEvent {
        val context = SimpleDataContext.builder()
        if (withProject) context.add(CommonDataKeys.PROJECT, project)
        if (file != null) context.add(CommonDataKeys.VIRTUAL_FILE, file)
        return TestActionEvent.createTestEvent(action, context.build())
    }

    private fun updated(action: AnAction, file: VirtualFile?, withProject: Boolean = true) =
        event(action, file, withProject).also(action::update)

    fun testItsNameIsVsCodes() {
        assertEquals("Open in Explorer", registered().templateText)
    }

    fun testFromTheSplitEditorsToolbarItOpensTheFilesExplorer() {
        val file = fileNamed("toolbar.gv")
        val button = splitToolbarActions(file).filterIsInstance<OpenInExplorerAction>().single()
        assertTrue(updated(button, null).presentation.isEnabledAndVisible)

        button.actionPerformed(event(button, null))

        assertEquals(listOf("Explore toolbar.gv"), explorerTabs().map { it.name })
        assertSame(file, explorerTabs().single().source)
    }

    fun testTheSplitEditorsToolbarStartsWithTheEngineButton() {
        val actions = splitToolbarActions(fileNamed("toolbar.gv"))

        assertEquals(listOf(SelectEngineAction::class.java, OpenInExplorerAction::class.java), actions.map { it.javaClass })
    }

    fun testFromAMenuItOpensTheExplorerOfTheFileTheMenuIsFor() {
        val file = fileNamed("menu.dot")
        assertTrue(updated(registered(), file).presentation.isEnabledAndVisible)

        registered().actionPerformed(event(registered(), file))
        registered().actionPerformed(event(registered(), file))

        assertEquals(listOf("Explore menu.dot"), explorerTabs().map { it.name })
    }

    fun testItIsInTheEditorsMenuTheTabsMenuAndTheProjectViewsMenu() {
        val actions = ActionManager.getInstance()
        for (group in listOf(IdeActions.GROUP_EDITOR_POPUP, IdeActions.GROUP_EDITOR_TAB_POPUP, IdeActions.GROUP_PROJECT_VIEW_POPUP)) {
            val menu = actions.getAction(group) as DefaultActionGroup
            assertTrue(group, menu.getChildren(actions).any { it is OpenInExplorerAction })
        }
    }

    fun testForAFileThatIsNotDotItIsDisabledAndHidden() {
        val event = updated(registered(), myFixture.addFileToProject("a.txt", "text").virtualFile)

        assertFalse(event.presentation.isEnabled)
        assertFalse(event.presentation.isVisible)
    }

    fun testWithNoFileOrNoProjectItIsDisabledAndHidden() {
        assertFalse(updated(registered(), null).presentation.isEnabledAndVisible)
        assertFalse(updated(registered(), fileNamed("a.dot"), withProject = false).presentation.isVisible)
    }

    fun testInAnExplorerTabItIsHiddenAsInVsCode() {
        val tab = ExplorerVirtualFile(fileNamed("a.dot"))

        assertFalse(updated(registered(), tab).presentation.isEnabledAndVisible)
    }
}
