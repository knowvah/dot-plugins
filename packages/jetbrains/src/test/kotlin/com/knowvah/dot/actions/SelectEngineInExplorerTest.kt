package com.knowvah.dot.actions

import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.actionSystem.DefaultActionGroup
import com.intellij.openapi.actionSystem.IdeActions
import com.intellij.openapi.actionSystem.impl.SimpleDataContext
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.FileEditorManagerTestCase
import com.intellij.testFramework.TestActionEvent
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.engine.EngineOverrides
import com.knowvah.dot.explorer.ExplorerService
import com.knowvah.dot.explorer.ExplorerVirtualFile
import com.knowvah.dot.explorer.message
import com.knowvah.dot.explorer.notificationsOf

/** Select Layout Engine in an explorer tab. With the IDE's real editor manager, so the tab is really open. */
class SelectEngineInExplorerTest : FileEditorManagerTestCase() {
    private val service get() = ExplorerService.getInstance(project)

    override fun tearDown() {
        try {
            EngineOverrides.getInstance(project).loadState(EngineOverrides.State())
        } finally {
            super.tearDown()
        }
    }

    private fun registered() = ActionManager.getInstance().getAction("com.knowvah.dot.SelectEngine") as SelectEngineAction

    private fun explored(name: String): VirtualFile {
        val file = myFixture.addFileToProject(name, "digraph { a -> b }").virtualFile
        service.open(file)
        return file
    }

    private fun tell(file: VirtualFile, json: String) = service.editorFor(file)!!.controller.handle(message(json))

    fun testInAnExplorerTabItIsEnabledUnderItsOwnName() {
        val file = explored("a.gv")
        val context = SimpleDataContext.builder().add(CommonDataKeys.PROJECT, project).add(CommonDataKeys.VIRTUAL_FILE, ExplorerVirtualFile(file)).build()

        val event = TestActionEvent.createTestEvent(registered(), context).also(registered()::update)

        assertTrue(event.presentation.isEnabledAndVisible)
        assertEquals("Select Layout Engine", event.presentation.text)
    }

    fun testItIsInTheTabsMenuWhereAnExplorerTabHasIt() {
        val menu = ActionManager.getInstance().getAction(IdeActions.GROUP_EDITOR_TAB_POPUP) as DefaultActionGroup

        assertTrue(menu.getChildren(ActionManager.getInstance()).any { it is SelectEngineAction })
    }

    fun testAPickForAFileWithItsOwnPositionsSaysTheExplorerKeepsThemAndIsStillRemembered() {
        val file = explored("placed.gv")
        tell(file, """{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}""")
        val shown = notificationsOf(project, testRootDisposable)

        registered().choose(project, file, "fdp", explored = true)

        assertEquals(
            listOf("This file has its own positions, so the explorer keeps them. The preview uses the engine you picked."),
            shown.map { it.content },
        )
        assertEquals("fdp", EngineChoice.remembered(project, file))
    }

    fun testAPickForAFileThatNeededALayoutSaysNothing() {
        val file = explored("free.gv")
        tell(file, """{"type":"layout","state":"started","engine":"dot"}""")
        val shown = notificationsOf(project, testRootDisposable)

        registered().choose(project, file, "fdp", explored = true)

        assertTrue(shown.isEmpty())
        assertEquals("fdp", EngineChoice.remembered(project, file))
    }

    fun testAPickFromTheFilesOwnEditorSaysNothingEvenIfTheExplorerKeepsItsPositions() {
        val file = explored("both.gv")
        tell(file, """{"type":"result","result":{"status":"ready","nodes":2,"edges":1}}""")
        val shown = notificationsOf(project, testRootDisposable)

        registered().choose(project, file, "fdp")

        assertTrue(shown.isEmpty())
        assertEquals("fdp", EngineChoice.remembered(project, file))
    }
}
