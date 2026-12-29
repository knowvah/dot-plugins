package com.knowvah.dot.settings

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.options.ConfigurationException
import com.intellij.testFramework.fixtures.BasePlatformTestCase

class DotConfigurableTest : BasePlatformTestCase() {
    private val settings get() = DotSettings.getInstance()
    private lateinit var page: DotConfigurable
    private var fired = 0

    override fun setUp() {
        super.setUp()
        settings.loadState(DotSettings.State())
        ApplicationManager.getApplication().messageBus.connect(testRootDisposable)
            .subscribe(DotSettings.CHANGED, DotSettingsListener { fired++ })
        page = DotConfigurable()
        page.createComponent()
        page.reset()
    }

    override fun tearDown() {
        try {
            page.disposeUIResources()
            settings.loadState(DotSettings.State())
        } finally {
            super.tearDown()
        }
    }

    fun testThePageIsCalledDot() {
        assertEquals("DOT", page.displayName)
    }

    fun testThePageShowsTheStoredValuesAndIsNotModified() {
        assertEquals("dot", page.engineBox.selectedItem)
        assertEquals("60", page.timeoutField.text)
        assertFalse(page.colorBox.isSelected)
        assertFalse(page.isModified)
    }

    fun testThePageOffersTheElevenEngines() {
        assertEquals(11, page.engineBox.itemCount)
    }

    fun testAChangedValueIsAppliedAndFiresTheTopicOnce() {
        page.engineBox.selectedItem = "circo"
        page.timeoutField.text = "12"
        page.colorBox.isSelected = true
        assertTrue(page.isModified)

        page.apply()

        assertEquals(DotSettingsValues("circo", 12.0, useCurrentColor = true), settings.values())
        assertEquals(1, fired)
        assertFalse(page.isModified)
    }

    fun testResetPutsTheStoredValuesBack() {
        page.engineBox.selectedItem = "circo"
        page.timeoutField.text = "12"

        page.reset()

        assertEquals("dot", page.engineBox.selectedItem)
        assertEquals("60", page.timeoutField.text)
        assertFalse(page.isModified)
    }

    fun testATimeoutBelowOneSecondIsRefusedAndNothingIsStored() {
        page.timeoutField.text = "0"
        assertTrue(page.isModified)

        try {
            page.apply()
            fail("apply() took a timeout of 0")
        } catch (refused: ConfigurationException) {
            assertEquals("Enter the render timeout as a number of seconds, 1 or more.", refused.localizedMessage)
        }
        assertEquals(60_000L, settings.renderTimeoutMs())
        assertEquals(0, fired)
    }
}
