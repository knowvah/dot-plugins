package com.knowvah.dot.settings

import com.intellij.openapi.application.ApplicationManager
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.util.xmlb.XmlSerializer

class DotSettingsTest : BasePlatformTestCase() {
    private val settings get() = DotSettings.getInstance()
    private var fired = 0

    override fun setUp() {
        super.setUp()
        settings.loadState(DotSettings.State())
        ApplicationManager.getApplication().messageBus.connect(testRootDisposable)
            .subscribe(DotSettings.CHANGED, DotSettingsListener { fired++ })
    }

    override fun tearDown() {
        try {
            settings.loadState(DotSettings.State())
        } finally {
            super.tearDown()
        }
    }

    fun testFreshSettingsAreTheDefaults() {
        assertEquals("dot", settings.defaultEngine())
        assertEquals(60_000L, settings.renderTimeoutMs())
        assertFalse(settings.useCurrentColor)
        assertNull(settings.controlsCorner)
    }

    fun testABadStoredEngineAndTimeoutAreReadAsSafeValues() {
        settings.loadState(DotSettings.State().apply { defaultEngine = "bogus"; renderTimeoutSeconds = 0.0 })

        assertEquals("dot", settings.defaultEngine())
        assertEquals(1_000L, settings.renderTimeoutMs())
    }

    fun testAnUpdateIsHeldAndFiresTheTopicOnce() {
        settings.update(DotSettingsValues("neato", 5.0, useCurrentColor = true))

        assertEquals("neato", settings.defaultEngine())
        assertEquals(5_000L, settings.renderTimeoutMs())
        assertTrue(settings.useCurrentColor)
        assertEquals(1, fired)
    }

    fun testAnUpdateThatChangesNothingDoesNotFire() {
        settings.update(settings.values())

        assertEquals(0, fired)
    }

    fun testTheControlsCornerIsHeldWithoutFiring() {
        settings.controlsCorner = "bottom-left"

        assertEquals("bottom-left", settings.controlsCorner)
        assertEquals(0, fired)
    }

    /** The key names are a contract from 1.0.0: a user's stored settings are read by them. */
    fun testTheStoredKeysAreTheContract() {
        settings.update(DotSettingsValues("fdp", 7.0, useCurrentColor = true))
        settings.controlsCorner = "top-right"

        val stored = XmlSerializer.serialize(settings.state)
        val options = stored.getChildren("option").associate { it.getAttributeValue("name") to it.getAttributeValue("value") }

        assertEquals(
            mapOf("defaultEngine" to "fdp", "renderTimeoutSeconds" to "7.0", "useCurrentColor" to "true", "explorerControlsCorner" to "top-right"),
            options,
        )
    }
}
