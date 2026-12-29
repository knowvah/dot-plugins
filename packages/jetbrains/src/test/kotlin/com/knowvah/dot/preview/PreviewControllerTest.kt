package com.knowvah.dot.preview

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.intellij.ide.ui.LafManager
import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.command.WriteCommandAction
import com.intellij.openapi.editor.Document
import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.LightVirtualFile
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.engine.EngineChoice
import com.knowvah.dot.engine.EngineOverrides
import com.knowvah.dot.settings.DotSettings
import com.knowvah.dot.settings.DotSettingsValues
import com.knowvah.dot.web.PageHandle
import java.awt.Color

private const val TEXT = "// engine: neato\ndigraph { a -> b }"

class PreviewControllerTest : BasePlatformTestCase() {
    private val sent = mutableListOf<JsonObject>()
    private var reloads = 0
    private val timedOut = mutableListOf<VirtualFile>()

    /** As the editor's alarm: asking again drops what was waiting. */
    private var waiting: (() -> Unit)? = null
    private var asked = 0

    private var theme = colors(Color.BLACK)
    private val source = PreviewSource()
    private lateinit var file: VirtualFile
    private lateinit var document: Document
    private lateinit var controller: PreviewController

    private val page = object : PageHandle {
        override fun send(message: JsonObject) {
            sent += message
        }

        override fun reload() {
            reloads++
        }
    }

    override fun setUp() {
        super.setUp()
        file = myFixture.configureByText("a.dot", TEXT).virtualFile
        document = myFixture.editor.document
        controller = PreviewController(PreviewTarget(project, file, document), source, page, debounce = { run -> asked++; waiting = run }) { theme }
        Disposer.register(testRootDisposable, controller)
        project.messageBus.connect(testRootDisposable).subscribe(PreviewController.TIMED_OUT, PreviewTimeoutListener(timedOut::add))
    }

    override fun tearDown() {
        try {
            DotSettings.getInstance().loadState(DotSettings.State())
            EngineOverrides.getInstance(project).loadState(EngineOverrides.State())
        } finally {
            super.tearDown()
        }
    }

    private fun colors(foreground: Color) = ThemeColors(foreground, Color.WHITE, Color.RED, Color.PINK, Color.RED, "Menlo")

    private fun lookChanged() =
        ApplicationManager.getApplication().messageBus.syncPublisher(LafManagerListener.TOPIC).lookAndFeelChanged(LafManager.getInstance())

    private fun editorColorsChanged() =
        ApplicationManager.getApplication().messageBus.syncPublisher(EditorColorsManager.TOPIC).globalSchemeChange(null)

    private fun message(json: String): JsonObject = JsonParser.parseString(json).asJsonObject

    private fun start() {
        controller.shown(true)
        controller.handle(message("""{"type":"ready"}"""))
    }

    private fun types() = sent.map { it.get("type").asString }

    private fun textOf(render: JsonObject) =
        source.answer(mapOf("id" to render.get("id").asString))?.bytes?.toString(Charsets.UTF_8)

    private fun type(text: String) = WriteCommandAction.runWriteCommandAction(project) { document.insertString(document.textLength, text) }

    fun testNothingIsSentBeforeThePageListens() {
        controller.shown(true)
        type(" ")
        waiting?.invoke()

        assertEquals(emptyList<JsonObject>(), sent)
    }

    fun testWhenThePageListensItGetsTheThemeAndThenTheFirstRender() {
        start()

        assertEquals(listOf("theme", "render"), types())
        assertEquals("""{"type":"render","id":1,"engine":"neato","useCurrentColor":false,"timeoutMs":60000}""", sent[1].toString())
        assertEquals(TEXT, textOf(sent[1]))
    }

    fun testThreeChangesInARowGiveOneRenderWithTheNewestText() {
        start()
        sent.clear()

        type("\n// one")
        type("\n// two")
        type("\n// three")
        assertEquals(3, asked)
        assertEquals(emptyList<JsonObject>(), sent)
        waiting!!.invoke()

        assertEquals(listOf("render"), types())
        assertEquals("$TEXT\n// one\n// two\n// three", textOf(sent[0]))
        assertEquals(2, sent[0].get("id").asInt)
    }

    fun testASettingsChangeGivesOneRenderWithTheNewSettings() {
        start()
        sent.clear()

        DotSettings.getInstance().update(DotSettingsValues("fdp", 5.0, useCurrentColor = true))

        assertEquals(listOf("render"), types())
        assertEquals("neato", sent[0].get("engine").asString)
        assertTrue(sent[0].get("useCurrentColor").asBoolean)
        assertEquals(5000, sent[0].get("timeoutMs").asInt)
    }

    fun testAnEngineChangeForThisFileGivesOneRenderWithThatEngine() {
        start()
        sent.clear()

        EngineChoice.pick(project, file, document.text, "circo")

        assertEquals(listOf("render"), types())
        assertEquals("circo", sent[0].get("engine").asString)
    }

    fun testAnEngineChangeForAnotherFileGivesNone() {
        start()
        sent.clear()

        EngineChoice.pick(project, LightVirtualFile("b.dot", "graph {}"), "graph {}", "circo")

        assertEquals(emptyList<JsonObject>(), sent)
    }

    fun testAThemeChangeSendsTheThemeAndThenOneRender() {
        start()
        sent.clear()

        theme = colors(Color.GRAY)
        lookChanged()

        assertEquals(listOf("theme", "render"), types())
        assertEquals("#808080", sent[0].getAsJsonObject("colors").get("foreground").asString)
    }

    fun testAChangeOfTheEditorsColoursAloneDoesTheSame() {
        start()
        sent.clear()

        theme = colors(Color.GRAY)
        editorColorsChanged()

        assertEquals(listOf("theme", "render"), types())
    }

    // The IDE reports one change of theme twice: once for its own look, once for the editor's colours.
    fun testOneChangeOfThemeReportedTwiceGivesOneRender() {
        start()
        sent.clear()

        lookChanged()
        assertEquals("the colours the page has are still right", emptyList<JsonObject>(), sent)
        theme = colors(Color.GRAY)
        editorColorsChanged()
        lookChanged()

        assertEquals(listOf("theme", "render"), types())
    }

    fun testAThemeChangeWhileThePageLoadsReachesItWhenItListens() {
        theme = colors(Color.GRAY)
        lookChanged()
        assertEquals(emptyList<JsonObject>(), sent)

        start()

        assertEquals("#808080", sent[0].getAsJsonObject("colors").get("foreground").asString)
    }

    fun testAHiddenPreviewDoesNotRenderAndCatchesUpWhenShown() {
        start()
        controller.shown(false)
        sent.clear()

        type("\n// more")
        waiting!!.invoke()
        assertEquals(emptyList<JsonObject>(), sent)

        controller.shown(true)
        assertEquals(listOf("render"), types())
        assertEquals("$TEXT\n// more", textOf(sent[0]))
    }

    fun testShowingAnUpToDatePreviewAgainRendersNothing() {
        start()
        sent.clear()

        controller.shown(false)
        controller.shown(true)

        assertEquals(emptyList<JsonObject>(), sent)
    }

    fun testAPageThatListensWhileHiddenGetsTheThemeAndRendersWhenShown() {
        controller.handle(message("""{"type":"ready"}"""))
        assertEquals(listOf("theme"), types())

        controller.shown(true)

        assertEquals(listOf("theme", "render"), types())
    }

    fun testATimedOutRenderIsPassedOnWithTheFile() {
        start()

        controller.handle(message("""{"type":"rendered","id":1,"ok":false,"timedOut":true}"""))

        assertEquals(listOf(file), timedOut)
    }

    fun testOtherRenderReportsArePassedOnToNobody() {
        start()
        type(" ")
        waiting!!.invoke()

        controller.handle(message("""{"type":"rendered","id":2,"ok":true,"timedOut":false}"""))
        controller.handle(message("""{"type":"rendered","id":1,"ok":false,"timedOut":true}"""))
        controller.handle(message("""{"type":"rendered","id":"2","ok":false,"timedOut":"yes"}"""))
        controller.handle(message("""{"type":"rendered"}"""))

        assertEquals(emptyList<VirtualFile>(), timedOut)
    }

    fun testAfterTheEditorIsClosedNothingHappensAnyMore() {
        start()
        sent.clear()
        Disposer.dispose(controller)

        controller.handle(message("""{"type":"rendered","id":1,"ok":false,"timedOut":true}"""))
        controller.handle(message("""{"type":"ready"}"""))
        controller.shown(true)
        controller.crashed()
        type(" ")
        DotSettings.getInstance().update(DotSettingsValues("fdp", 5.0, useCurrentColor = true))

        assertEquals(emptyList<JsonObject>(), sent)
        assertEquals(emptyList<VirtualFile>(), timedOut)
        assertEquals(0, asked)
        assertEquals(0, reloads)
    }

    fun testAfterThePagesProcessEndsThePageIsLoadedAgainAndSaysTheRenderFailed() {
        start()
        sent.clear()

        controller.crashed()
        assertEquals(1, reloads)
        assertEquals("nothing goes to a page that is loading", emptyList<JsonObject>(), sent)

        controller.handle(message("""{"type":"ready"}"""))

        assertEquals(listOf("theme", "render"), types())
        assertNull("the text that ended the process is not drawn again by itself", textOf(sent[1]))
    }

    fun testATextChangedWhileThePageLoadsAgainIsDrawn() {
        start()
        controller.crashed()
        sent.clear()

        type("\n// changed")
        waiting!!.invoke()
        assertEquals("nothing goes to a page that is loading", emptyList<JsonObject>(), sent)
        controller.handle(message("""{"type":"ready"}"""))

        assertEquals(listOf("theme", "render"), types())
        assertEquals("$TEXT\n// changed", textOf(sent[1]))
    }

    fun testAfterACrashTheNextChangeRendersAgain() {
        start()
        controller.crashed()
        controller.handle(message("""{"type":"ready"}"""))
        sent.clear()

        type("\n// smaller")
        waiting!!.invoke()

        assertEquals(listOf("render"), types())
        assertEquals("$TEXT\n// smaller", textOf(sent[0]))
    }
}
