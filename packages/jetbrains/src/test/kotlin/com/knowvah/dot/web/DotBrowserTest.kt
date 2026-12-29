package com.knowvah.dot.web

import com.google.gson.JsonObject
import com.intellij.openapi.util.Disposer
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.ui.components.JBLabel

class DotBrowserTest : BasePlatformTestCase() {
    fun testWithoutJcefThereIsAnExplanationInPlaceOfThePage() {
        val browser = DotBrowser(Page.PREVIEW, emptyMap(), onMessage = {}, onCrash = {}, supported = false)
        Disposer.register(testRootDisposable, browser)

        val label = browser.component as JBLabel

        assertEquals(
            "The DOT preview and explorer need the IDE's embedded browser (JCEF), which this IDE runs without. Editing is unaffected.",
            label.text,
        )
    }

    fun testWithoutJcefSendingAndReloadingDoNothing() {
        val browser = DotBrowser(Page.EXPLORER, emptyMap(), onMessage = { fail("no page can send") }, onCrash = { fail("no process can end") }, supported = false)
        Disposer.register(testRootDisposable, browser)

        browser.send(JsonObject().apply { addProperty("type", "changed") })
        browser.reload()

        assertTrue(browser.component is JBLabel)
    }
}
