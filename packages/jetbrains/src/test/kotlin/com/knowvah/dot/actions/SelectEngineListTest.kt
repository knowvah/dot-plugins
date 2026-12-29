package com.knowvah.dot.actions

import com.intellij.openapi.actionSystem.ActionManager
import com.intellij.openapi.actionSystem.ActionPlaces
import com.intellij.openapi.actionSystem.ActionUiKind
import com.intellij.openapi.actionSystem.AnActionEvent
import com.intellij.openapi.actionSystem.CommonDataKeys
import com.intellij.openapi.actionSystem.PlatformCoreDataKeys
import com.intellij.openapi.actionSystem.impl.SimpleDataContext
import com.intellij.openapi.ui.popup.JBPopup
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.TestActionEvent
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.ui.SimpleColoredComponent
import com.intellij.ui.UiInterceptors
import com.intellij.util.ui.UIUtil
import com.knowvah.dot.engine.EngineOverrides
import java.awt.GraphicsEnvironment
import java.awt.event.MouseEvent
import javax.swing.JButton
import javax.swing.JList
import javax.swing.JPanel

private const val ACTION_ID = "com.knowvah.dot.SelectEngine"

/**
 * The list the action shows. Most tests read it from the popup before it is shown, so they need no display. Where
 * the action itself shows it, the IDE hands the popup to the test in place of showing it.
 */
class SelectEngineListTest : BasePlatformTestCase() {
    private var shown: JBPopup? = null

    override fun setUp() {
        super.setUp()
        // "Possible": one test shows no list, and an interceptor that must be used would fail it.
        UiInterceptors.registerPossible(
            testRootDisposable,
            object : UiInterceptors.UiInterceptor<JBPopup>(JBPopup::class.java) {
                override fun doIntercept(component: JBPopup) {
                    shown = component
                    Disposer.register(testRootDisposable, component)
                }
            },
        )
    }

    override fun tearDown() {
        try {
            EngineOverrides.getInstance(project).loadState(EngineOverrides.State())
        } finally {
            super.tearDown()
        }
    }

    private fun fileNamed(name: String, text: String = "// engine: neato\ndigraph { a -> b }"): VirtualFile =
        myFixture.configureByText(name, text).virtualFile

    private fun context(file: VirtualFile) = SimpleDataContext.builder()
        .add(CommonDataKeys.PROJECT, project)
        .add(CommonDataKeys.VIRTUAL_FILE, file)
        .add(PlatformCoreDataKeys.CONTEXT_COMPONENT, JPanel())
        .build()

    @Suppress("UNCHECKED_CAST")
    private fun listIn(popup: JBPopup): JList<EngineItem> = UIUtil.findComponentOfType(popup.content, JList::class.java) as JList<EngineItem>

    /** The list of the popup the action showed. */
    private fun shownList(): JList<EngineItem> = listIn(shown!!)

    /** The list for [file] as the action makes it, without showing it. */
    private fun listFor(file: VirtualFile, action: SelectEngineAction = SelectEngineAction()): JList<EngineItem> {
        val popup = action.popup(project, file)
        Disposer.register(testRootDisposable, popup)
        return listIn(popup)
    }

    private fun items(list: JList<EngineItem>) = (0 until list.model.size).map(list.model::getElementAt)

    private fun rowText(list: JList<EngineItem>, index: Int): String {
        val row = list.cellRenderer.getListCellRendererComponent(list, list.model.getElementAt(index), index, false, false)
        return UIUtil.uiTraverser(row).filter(SimpleColoredComponent::class.java).first()!!.getCharSequence(false).toString()
    }

    fun testTheListHasTheElevenEnginesWithTheOneInUseSelected() {
        val list = listFor(fileNamed("a.dot"))

        assertEquals(engineItems("neato"), items(list))
        assertEquals(EngineItem("neato", current = true), list.selectedValue)
    }

    fun testTheListMarksOnlyTheEngineInUse() {
        val list = listFor(fileNamed("a.dot"))

        assertEquals("dot", rowText(list, 0))
        assertEquals("neato  current", rowText(list, 1))
    }

    fun testTheListFollowsARememberedPick() {
        val file = fileNamed("a.dot")
        val action = SelectEngineAction()
        action.choose(project, file, "circo")

        assertEquals(EngineItem("circo", current = true), listFor(file, action).selectedValue)
    }

    fun testFromAMenuItShowsTheSameList() {
        // For a menu the IDE works out a place on the screen before it hands the popup over, and for that it makes
        // a window when none is active. A JVM without a display (a Linux CI runner) cannot make one.
        if (GraphicsEnvironment.isHeadless()) return
        val file = fileNamed("a.dot")
        val action = SelectEngineAction()

        action.actionPerformed(TestActionEvent.createTestEvent(action, context(file)))

        assertEquals(engineItems("neato"), items(shownList()))
    }

    fun testFromTheToolbarButtonItShowsTheSameList() {
        val file = fileNamed("a.dot")
        val button = SelectEngineAction(file)
        val click = MouseEvent(JButton(), MouseEvent.MOUSE_CLICKED, 0, 0, 1, 1, 1, false)
        val event = AnActionEvent.createEvent(context(file), button.templatePresentation.clone(), ActionPlaces.EDITOR_TOOLBAR, ActionUiKind.TOOLBAR, click)

        button.actionPerformed(event)

        assertEquals(engineItems("neato"), items(shownList()))
    }

    fun testForAFileThatIsNotDotItShowsNothing() {
        val action = ActionManager.getInstance().getAction(ACTION_ID) as SelectEngineAction

        action.actionPerformed(TestActionEvent.createTestEvent(action, context(fileNamed("a.txt"))))

        assertNull(shown)
    }
}
