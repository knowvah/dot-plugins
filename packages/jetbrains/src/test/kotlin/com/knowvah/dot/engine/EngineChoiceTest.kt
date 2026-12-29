package com.knowvah.dot.engine

import com.intellij.openapi.project.ProjectManager
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.LightVirtualFile
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.util.xmlb.XmlSerializer
import com.knowvah.dot.settings.DotSettings
import com.knowvah.dot.settings.DotSettingsValues

private const val WITH_DIRECTIVE = "// engine: neato\ndigraph {}"
private const val PLAIN = "digraph {}"

class EngineChoiceTest : BasePlatformTestCase() {
    private val file = LightVirtualFile("a.dot", WITH_DIRECTIVE)
    private val overrides get() = EngineOverrides.getInstance(project)
    private val changed = mutableListOf<VirtualFile>()

    override fun setUp() {
        super.setUp()
        overrides.loadState(EngineOverrides.State())
        project.messageBus.connect(testRootDisposable).subscribe(EngineChoice.CHANGED, EngineChoiceListener(changed::add))
    }

    override fun tearDown() {
        try {
            overrides.loadState(EngineOverrides.State())
            DotSettings.getInstance().loadState(DotSettings.State())
        } finally {
            super.tearDown()
        }
    }

    fun testWithNoMemoryTheDirectiveBeatsTheSetting() {
        assertEquals("neato", EngineChoice.chosen(project, file, WITH_DIRECTIVE))
        assertNull(EngineChoice.remembered(project, file))
    }

    fun testWithNoMemoryAndNoDirectiveTheSettingCounts() {
        DotSettings.getInstance().update(DotSettingsValues("sfdp", 60.0, useCurrentColor = false))

        assertEquals("sfdp", EngineChoice.chosen(project, file, PLAIN))
    }

    fun testARememberedEngineBeatsTheDirective() {
        EngineChoice.pick(project, file, WITH_DIRECTIVE, "fdp")

        assertEquals("fdp", EngineChoice.chosen(project, file, WITH_DIRECTIVE))
        assertEquals("fdp", EngineChoice.remembered(project, file))
        assertEquals(listOf<VirtualFile>(file), changed)
    }

    fun testPickingTheDirectivesEngineRemovesTheEntryAndFires() {
        EngineChoice.pick(project, file, WITH_DIRECTIVE, "fdp")
        changed.clear()

        EngineChoice.pick(project, file, WITH_DIRECTIVE, "neato")

        assertNull(EngineChoice.remembered(project, file))
        assertTrue(overrides.state.engines.isEmpty())
        assertEquals("neato", EngineChoice.chosen(project, file, WITH_DIRECTIVE))
        assertEquals(listOf<VirtualFile>(file), changed)
    }

    fun testPickingTheSettingsEngineForAPlainFileStoresNothing() {
        EngineChoice.pick(project, file, PLAIN, "dot")

        assertTrue(overrides.state.engines.isEmpty())
        assertEquals(listOf<VirtualFile>(file), changed)
    }

    fun testClearForgetsTheEngineAndFires() {
        EngineChoice.pick(project, file, WITH_DIRECTIVE, "fdp")
        changed.clear()

        EngineChoice.clear(project, file)

        assertNull(EngineChoice.remembered(project, file))
        assertEquals(listOf<VirtualFile>(file), changed)
    }

    fun testAStoredValueThatIsNoEngineCountsAsNoMemory() {
        overrides.loadState(EngineOverrides.State().apply { engines[file.url] = "bogus" })

        assertNull(EngineChoice.remembered(project, file))
        assertEquals("neato", EngineChoice.chosen(project, file, WITH_DIRECTIVE))
    }

    fun testAnotherFileHasItsOwnMemory() {
        EngineChoice.pick(project, file, WITH_DIRECTIVE, "fdp")

        assertNull(EngineChoice.remembered(project, LightVirtualFile("b.dot", PLAIN)))
    }

    fun testAnotherProjectDoesNotSeeTheMemory() {
        EngineChoice.pick(project, file, WITH_DIRECTIVE, "fdp")

        val other = ProjectManager.getInstance().defaultProject
        assertNotSame(project, other)
        assertNull(EngineChoice.remembered(other, file))
        assertEquals("neato", EngineChoice.chosen(other, file, WITH_DIRECTIVE))
    }

    /** The stored shape is a contract from 1.0.0: a map named `engines`, file URL to engine. */
    fun testTheStoredShapeIsTheContract() {
        EngineChoice.pick(project, file, WITH_DIRECTIVE, "fdp")

        val option = XmlSerializer.serialize(overrides.state).getChild("option")
        val entry = option.getChild("map").getChild("entry")

        assertEquals("engines", option.getAttributeValue("name"))
        assertEquals(file.url, entry.getAttributeValue("key"))
        assertEquals("fdp", entry.getAttributeValue("value"))
    }
}
