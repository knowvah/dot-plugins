package com.knowvah.dot.smoke

import com.knowvah.dot.explorer.ExplorerReport
import com.knowvah.dot.preview.PreviewReport
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class JudgeTest {
    private val fiveByFour = ExplorerExpectation(nodes = 5, edges = 4, layout = "done", engine = "dot")

    @Test
    fun aPreviewIsNotJudgedBeforeItsPageReports() {
        assertNull(judgePreview(expectOk = true, report = null))
    }

    @Test
    fun aPreviewPassesWhenItsPageReportsWhatIsExpected() {
        assertEquals(Verdict(true, "ok true, timed out false"), judgePreview(true, PreviewReport(ok = true, timedOut = false)))
        assertEquals(Verdict(true, "ok false, timed out false"), judgePreview(false, PreviewReport(ok = false, timedOut = false)))
    }

    @Test
    fun aPreviewFailsWhenItsPageReportsTheOpposite() {
        assertEquals(Verdict(false, "ok false, timed out true"), judgePreview(true, PreviewReport(ok = false, timedOut = true)))
        assertEquals(Verdict(false, "ok true, timed out false"), judgePreview(false, PreviewReport(ok = true, timedOut = false)))
    }

    @Test
    fun anExplorerIsNotJudgedWhileItsFileIsStillBeingOpened() {
        assertNull(judgeExplorer(fiveByFour, ExplorerReport(null, null, null, null, null)))
        assertNull(judgeExplorer(fiveByFour, ExplorerReport("needs-layout", 5, null, "started", "dot")))
        assertNull(judgeExplorer(fiveByFour, ExplorerReport("needs-layout", 5, null, "done", "dot")))
    }

    @Test
    fun anExplorerPassesWhenTheFileIsReadyAsExpected() {
        val verdict = judgeExplorer(fiveByFour, ExplorerReport("ready", 5, 4, "done", "dot"))

        assertEquals(Verdict(true, "ready, 5 nodes, 4 edges, layout done with dot"), verdict)
    }

    @Test
    fun anExplorerThatMustKeepTheFilesPositionsPassesOnlyWithoutALayout() {
        val kept = ExplorerExpectation(nodes = 5, edges = 5)

        assertEquals(Verdict(true, "ready, 5 nodes, 5 edges, no layout"), judgeExplorer(kept, ExplorerReport("ready", 5, 5, null, null)))
        assertEquals(
            Verdict(false, "ready, 5 nodes, 5 edges, layout done with dot"),
            judgeExplorer(kept, ExplorerReport("ready", 5, 5, "done", "dot")),
        )
    }

    @Test
    fun anExplorerFailsOnAnotherCountOrAnotherEngine() {
        assertEquals(false, judgeExplorer(fiveByFour, ExplorerReport("ready", 6, 4, "done", "dot"))!!.ok)
        assertEquals(false, judgeExplorer(fiveByFour, ExplorerReport("ready", 5, 3, "done", "dot"))!!.ok)
        assertEquals(false, judgeExplorer(fiveByFour, ExplorerReport("ready", 5, 4, "done", "neato"))!!.ok)
    }

    @Test
    fun anExplorerFailsAtOnceWhenTheOpenOrTheLayoutEndedBadly() {
        assertEquals(Verdict(false, "error, no layout"), judgeExplorer(fiveByFour, ExplorerReport("error", null, null, null, null)))
        assertEquals(Verdict(false, "cancelled, layout cancelled with dot"), judgeExplorer(fiveByFour, ExplorerReport("cancelled", null, null, "cancelled", "dot")))
        assertEquals(
            Verdict(false, "needs-layout, 5 nodes, layout failed with dot"),
            judgeExplorer(fiveByFour, ExplorerReport("needs-layout", 5, null, "failed", "dot")),
        )
    }

    @Test
    fun aMarkdownPreviewIsNotJudgedBeforeItHoldsADiagram() {
        assertNull(judgeDiagrams(null))
        assertNull(judgeDiagrams(0))
    }

    @Test
    fun aMarkdownPreviewPassesWithItsOneDiagramAndFailsWithMore() {
        assertEquals(Verdict(true, "1 diagram drawn"), judgeDiagrams(1))
        assertEquals(Verdict(false, "2 diagrams drawn, 1 expected"), judgeDiagrams(2))
    }

    @Test
    fun aPanIsReadFromTheProbesLineAndFromNoOther() {
        assertEquals(Pan(fps = 118.6, slowest1PercentMs = 8.5), panFrom("DOT_SMOKE_PAN 118.6 8.5"))
        assertEquals(Pan(fps = null, slowest1PercentMs = null), panFrom("DOT_SMOKE_PAN failed"))
        assertEquals(Pan(fps = null, slowest1PercentMs = null), panFrom("DOT_SMOKE_PAN 118.6"))
        assertNull(panFrom("deck: something else"))
        assertNull(panFrom(""))
    }

    @Test
    fun aGraphMeetsItsTargetsAtTheLimitAndAtTheRateItsDisplayRoundsTo() {
        val target = SpeedTarget(firstViewMs = 2_000, fps = 60)

        assertEquals(
            Verdict(true, "first view 2000 ms of 2000, 59.9 fps of 60, slowest 1% of frames 17.1 ms"),
            judgeSpeed(target, 2_000, Pan(59.9, 17.1)),
        )
        assertEquals(
            Verdict(true, "first view 640 ms of 2000, 118.6 fps of 60, slowest 1% of frames 8.5 ms"),
            judgeSpeed(target, 640, Pan(118.6, 8.5)),
        )
    }

    @Test
    fun aGraphMissesItsTargetsWhenItIsLateOrSlow() {
        val target = SpeedTarget(firstViewMs = 8_000, fps = 30)

        assertEquals(
            Verdict(false, "first view 8001 ms of 8000, 60.0 fps of 30, slowest 1% of frames 20.0 ms"),
            judgeSpeed(target, 8_001, Pan(60.0, 20.0)),
        )
        assertEquals(
            Verdict(false, "first view 3000 ms of 8000, 29.4 fps of 30, slowest 1% of frames 50.0 ms"),
            judgeSpeed(target, 3_000, Pan(29.4, 50.0)),
        )
    }

    @Test
    fun aGraphWhosePanCouldNotBeDrivenFails() {
        val verdict = judgeSpeed(SpeedTarget(2_000, 60), 640, Pan(null, null))

        assertEquals(Verdict(false, "first view 640 ms of 2000, the pan could not be driven"), verdict)
    }

    @Test
    fun anExplorerIsReadyOrNotOnceItsOpeningEnded() {
        assertNull(isReady(ExplorerReport(null, null, null, null, null)))
        assertEquals(true, isReady(ExplorerReport("ready", 5, 4, null, null)))
        assertEquals(false, isReady(ExplorerReport("error", null, null, null, null)))
    }

    @Test
    fun aSkippedCheckSaysWhyAndDoesNotFailTheRun() {
        val json = resultJson(
            listOf(
                CheckResult("preview of small.dot", Verdict(true, "ok true, timed out false")),
                CheckResult("speed of 4elt.gv", skipped("DOT_EXPLORER_GRAPHS_DIR is not set")),
            ),
        )

        assertEquals(
            """{"passed":true,"checks":[""" +
                """{"name":"preview of small.dot","ok":true,"skipped":false,"detail":"ok true, timed out false"},""" +
                """{"name":"speed of 4elt.gv","ok":true,"skipped":true,"detail":"DOT_EXPLORER_GRAPHS_DIR is not set"}]}""",
            json,
        )
    }

    @Test
    fun aRunOfSkippedChecksAloneHasNotPassed() {
        assertEquals(
            """{"passed":false,"checks":[{"name":"speed of 4elt.gv","ok":true,"skipped":true,"detail":"no graphs"}]}""",
            resultJson(listOf(CheckResult("speed of 4elt.gv", skipped("no graphs")))),
        )
    }

    @Test
    fun theResultFileListsEveryCheckInOrder() {
        val json = resultJson(
            listOf(
                CheckResult("preview of small.dot", Verdict(true, "ok true, timed out false")),
                CheckResult("explorer of small.dot", Verdict(false, "no report within 30 s")),
            ),
        )

        assertEquals(
            """{"passed":false,"checks":[""" +
                """{"name":"preview of small.dot","ok":true,"skipped":false,"detail":"ok true, timed out false"},""" +
                """{"name":"explorer of small.dot","ok":false,"skipped":false,"detail":"no report within 30 s"}]}""",
            json,
        )
    }

    @Test
    fun aRunWithNoCheckHasNotPassed() {
        assertEquals("""{"passed":false,"checks":[]}""", resultJson(emptyList()))
    }

    // The language checks. Each is asked until it passes; `waited` says that the time for that is over.

    private val dotKeyword = LanguageSeen(language = "KnowvahDOT", keywordColour = "DOT_KEYWORD")

    @Test
    fun aFileOfTheLanguageWithItsKeywordColouredPasses() {
        assertEquals(
            Verdict(true, "language KnowvahDOT, first keyword DOT_KEYWORD"),
            judgeLanguage(dotKeyword, dotKeyword, waited = false),
        )
    }

    @Test
    fun aFileIsNotJudgedWhileItsColoursMayStillCome() {
        assertNull(judgeLanguage(dotKeyword, LanguageSeen("KnowvahDOT", null), waited = false))
        assertNull(judgeLanguage(dotKeyword, LanguageSeen(null, null), waited = false))
    }

    @Test
    fun aMissingKeywordColourFailsTheLanguageCheck() {
        assertEquals(
            Verdict(false, "language KnowvahDOT, first keyword without a colour"),
            judgeLanguage(dotKeyword, LanguageSeen("KnowvahDOT", null), waited = true),
        )
        assertEquals(false, judgeLanguage(dotKeyword, LanguageSeen("KnowvahDOT", "DEFAULT_KEYWORD"), waited = true)!!.ok)
    }

    @Test
    fun anotherLanguageFailsTheLanguageCheck() {
        assertEquals(
            Verdict(false, "language TEXT, first keyword without a colour"),
            judgeLanguage(dotKeyword, LanguageSeen("TEXT", null), waited = true),
        )
        assertEquals(
            Verdict(false, "no language, first keyword without a colour"),
            judgeLanguage(dotKeyword, LanguageSeen(null, null), waited = true),
        )
    }

    @Test
    fun anErrorAtTheOperatorPasses() {
        assertEquals(Verdict(true, "1 error, one at 12-14"), judgeErrors(12 to 14, listOf(12 to 14), waited = false))
        assertEquals(Verdict(true, "2 errors, one at 12-14"), judgeErrors(12 to 14, listOf(3 to 4, 12 to 14), waited = true))
    }

    @Test
    fun errorsAreNotJudgedWhileTheFileIsStillBeingChecked() {
        assertNull(judgeErrors(12 to 14, emptyList(), waited = false))
        assertNull(judgeErrors(12 to 14, listOf(3 to 4), waited = false))
    }

    @Test
    fun aMissingErrorFailsItsCheck() {
        assertEquals(Verdict(false, "0 errors, none at 12-14"), judgeErrors(12 to 14, emptyList(), waited = true))
        assertEquals(Verdict(false, "1 error, none at 12-14"), judgeErrors(12 to 14, listOf(12 to 13), waited = true))
    }

    @Test
    fun aListOfSuggestionsWithBoxPasses() {
        assertEquals(Verdict(true, "3 suggestions, box among them"), judgeCompletion("box", listOf("ellipse", "box", "circle"), waited = false))
    }

    @Test
    fun aListIsNotJudgedWhileSuggestionsMayStillCome() {
        assertNull(judgeCompletion("box", emptyList(), waited = false))
        assertNull(judgeCompletion("box", listOf("ellipse"), waited = false))
    }

    @Test
    fun aMissingBoxFailsTheCompletionCheck() {
        assertEquals(Verdict(false, "0 suggestions, box not among them"), judgeCompletion("box", emptyList(), waited = true))
        assertEquals(Verdict(false, "2 suggestions, box not among them"), judgeCompletion("box", listOf("boxes", "ellipse"), waited = true))
    }

    @Test
    fun theLanguageChecksAreThreeEachWithItsOwnFile() {
        assertEquals(
            listOf("language of positioned.gv" to "positioned.gv", "error at the operator of operator.dot" to "operator.dot", "completion in shape.dot" to "shape.dot"),
            LANGUAGE_CHECKS.map { it.name to it.file },
        )
    }
}
