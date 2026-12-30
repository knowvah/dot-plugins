package com.knowvah.dot.inspections

import com.intellij.codeInsight.daemon.impl.HighlightInfo
import com.intellij.codeInsight.intention.EmptyIntentionAction
import com.intellij.codeInsight.intention.IntentionAction
import com.intellij.codeInsight.intention.IntentionActionDelegate
import com.intellij.codeInspection.LocalInspectionTool
import com.intellij.lang.annotation.HighlightSeverity
import com.intellij.psi.PsiErrorElement
import com.intellij.psi.util.PsiTreeUtil
import com.intellij.testFramework.fixtures.CodeInsightTestFixture
import com.knowvah.dot.lang.FixtureCase
import com.knowvah.dot.lang.SharedFixtures

/** A problem as `fixtures/diagnostics` writes it. A syntax error has its start only: D8 shares no more of it. */
data class Problem(
    val code: String,
    val level: String,
    val start: Int,
    val end: Int? = null,
    val message: String? = null,
    val fixTitle: String? = null,
)

/**
 * Runs inspections on the shared diagnostics cases and puts what the IDE shows beside what the TypeScript
 * `diagnose` gives, for the codes under test.
 */
object SharedDiagnostics {
    const val SYNTAX = "syntax"
    private val LEVELS = mapOf(HighlightSeverity.ERROR to "error", HighlightSeverity.WARNING to "warning", HighlightSeverity.WEAK_WARNING to "hint")

    val cases: List<FixtureCase> = SharedFixtures.cases("diagnostics")

    /** `DotEdgeOperator` is the inspection of the code `edge-operator`: the short name without `Dot`, in kebab case. */
    fun codeOf(shortName: String): String =
        shortName.removePrefix("Dot").replace(Regex("(?<=[a-z])(?=[A-Z])"), "-").lowercase()

    /** False when the case turns the check of unknown attributes off, as the VS Code setting does. */
    fun unknownAttributes(case: FixtureCase): Boolean =
        case.expected.asJsonObject["options"]?.asJsonObject?.get("unknownAttributes")?.asBoolean ?: true

    /** What the case expects of [codes] and of the parser, in the order of the file. */
    fun expected(case: FixtureCase, codes: Set<String>): List<Problem> =
        case.expected.asJsonObject["expected"].asJsonArray.map { it.asJsonObject }.mapNotNull { entry ->
            val code = entry["code"].asString
            val start = entry["start"].asInt
            when (code) {
                SYNTAX -> Problem(SYNTAX, "error", start)
                in codes -> Problem(code, entry["level"].asString, start, entry["end"].asInt, entry["message"].asString, entry["fix"]?.asJsonObject?.get("title")?.asString)
                else -> null
            }
        }

    /** The texts the case expects after each fix of [codes], in the order of the file. */
    fun expectedFixedTexts(case: FixtureCase, codes: Set<String>): List<String> =
        case.expected.asJsonObject["expected"].asJsonArray.map { it.asJsonObject }
            .filter { it["code"].asString in codes && it.has("fix") }
            .map { it["fix"].asJsonObject }
            .map { case.text.replaceRange(it["start"].asInt, it["end"].asInt, it["text"].asString) }

    /** False for the empty action the platform gives a problem without a fix, to hold the options of its inspection. */
    private fun isFix(action: IntentionAction): Boolean = IntentionActionDelegate.unwrap(action) !is EmptyIntentionAction

    private fun titleOfFix(info: HighlightInfo): String? {
        var title: String? = null
        info.findRegisteredQuickFix<Any?> { descriptor, _ ->
            if (isFix(descriptor.action)) title = descriptor.action.text
            null
        }
        return title
    }

    /** What the IDE shows for the case with [tools] on: their problems and the parser's errors, sorted by start. */
    fun found(fixture: CodeInsightTestFixture, case: FixtureCase, tools: List<LocalInspectionTool>): List<Problem> {
        fixture.enableInspections(*tools.toTypedArray())
        try {
            val file = fixture.configureByText("${case.name}.dot", case.text)
            val syntax = PsiTreeUtil.findChildrenOfType(file, PsiErrorElement::class.java).map { Problem(SYNTAX, "error", it.textRange.startOffset) }
            val own = fixture.doHighlighting().mapNotNull { info ->
                val tool = info.inspectionToolId ?: return@mapNotNull null
                Problem(codeOf(tool), LEVELS.getValue(info.severity), info.startOffset, info.endOffset, info.description, titleOfFix(info))
            }
            return (syntax + own).sortedBy { it.start }
        } finally {
            fixture.disableInspections(*tools.toTypedArray())
        }
    }

    /** The fixes of the file in the editor. */
    private fun fixes(fixture: CodeInsightTestFixture): List<IntentionAction> = fixture.getAllQuickFixes().filter(::isFix)

    /** The text of the case after each fix the IDE offers with [tools] on, each applied to the case as it was. */
    fun fixedTexts(fixture: CodeInsightTestFixture, case: FixtureCase, tools: List<LocalInspectionTool>): List<String> {
        fixture.enableInspections(*tools.toTypedArray())
        try {
            fixture.configureByText("${case.name}.dot", case.text)
            val count = fixes(fixture).size
            return (0 until count).map { index ->
                fixture.configureByText("${case.name}-$index.dot", case.text)
                fixture.launchAction(fixes(fixture)[index])
                fixture.editor.document.text
            }
        } finally {
            fixture.disableInspections(*tools.toTypedArray())
        }
    }
}
