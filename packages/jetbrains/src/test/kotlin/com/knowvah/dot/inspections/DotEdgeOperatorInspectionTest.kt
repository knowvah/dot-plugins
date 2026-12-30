package com.knowvah.dot.inspections

import com.intellij.codeInsight.daemon.impl.HighlightInfo
import com.intellij.codeInspection.LocalInspectionEP
import com.intellij.codeInspection.ex.LocalInspectionToolWrapper
import com.intellij.lang.annotation.HighlightSeverity
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.lang.model.DotModel

private const val CODE = "edge-operator"

/** The inspection as `plugin.xml` registers it, on the cases the TypeScript check wrote. */
class DotEdgeOperatorInspectionTest : BasePlatformTestCase() {
    private val tools = listOf(DotEdgeOperatorInspection())

    fun testEverySharedCaseShowsTheProblemsTheTypeScriptCheckGives() {
        val cases = SharedDiagnostics.cases
        val expected = cases.associate { it.name to SharedDiagnostics.expected(it, setOf(CODE)) }

        assertEquals(expected, cases.associate { it.name to SharedDiagnostics.found(myFixture, it, tools) })
        assertTrue(expected.values.flatten().count { it.code == CODE } >= 4)
        assertEquals(setOf("error"), expected.values.flatten().filter { it.code == CODE }.map { it.level }.toSet())
    }

    fun testEveryFixOfASharedCaseGivesTheTextTheTypeScriptFixGives() {
        for (case in SharedDiagnostics.cases) {
            assertEquals(case.name, SharedDiagnostics.expectedFixedTexts(case, setOf(CODE)), SharedDiagnostics.fixedTexts(myFixture, case, tools))
        }
    }

    fun testTheFixWritesTheOperatorOfTheGraph() {
        myFixture.enableInspections(*tools.toTypedArray())
        myFixture.configureByText("a.dot", "digraph { a -<caret>- b }")

        val fix = myFixture.findSingleIntention("Change to \"->\"")
        assertEquals("digraph { a -> b }", myFixture.getIntentionPreviewText(fix))
        myFixture.launchAction(fix)

        myFixture.checkResult("digraph { a -> b }")
        assertEquals(emptyList<HighlightInfo>(), myFixture.doHighlighting(HighlightSeverity.WEAK_WARNING))
    }

    fun testFixingAllInTheFileChangesEveryWrongOperator() {
        myFixture.enableInspections(*tools.toTypedArray())
        myFixture.configureByText("a.dot", "graph { a -<caret>> b -> c; d -- e }")

        myFixture.launchAction(myFixture.findSingleIntention("Fix all 'Wrong edge operator' problems in file"))

        myFixture.checkResult("graph { a -- b -- c; d -- e }")
    }

    fun testWithTheInspectionOffThereIsNoProblem() {
        myFixture.configureByText("a.dot", "digraph { a -- b }")

        assertEquals(emptyList<HighlightInfo>(), myFixture.doHighlighting(HighlightSeverity.WEAK_WARNING))
    }

    fun testTheInspectionIsRegisteredUnderDotAsAnErrorWithADescription() {
        val entry = LocalInspectionEP.LOCAL_INSPECTION.extensionList.single { it.shortName == "DotEdgeOperator" }

        assertEquals(
            listOf("KnowvahDOT", "DOT", "Wrong edge operator", "ERROR", true, DotEdgeOperatorInspection::class.java.name),
            listOf(entry.language, entry.groupDisplayName, entry.displayName, entry.level, entry.enabledByDefault, entry.implementationClass),
        )
        val description = LocalInspectionToolWrapper(entry).loadDescription().orEmpty()
        assertTrue(description, description.contains("Reports") && description.contains("<code>--</code>"))
        assertEquals(CODE, SharedDiagnostics.codeOf(entry.shortName))
    }

    // The rule, without an editor

    fun testTheRuleNamesTheOperatorThatDoesNotFitTheGraph() {
        fun findings(text: String) = edgeOperatorFindings(DotModel.of(myFixture.configureByText("r.dot", text)))

        assertEquals(
            listOf(DotFinding(15, 17, "A graph joins nodes with \"--\", not \"->\".", DotTextFix("Change to \"--\"", "--"))),
            findings("graph { a -- b -> c }"),
        )
        assertEquals(emptyList<DotFinding>(), findings("digraph { a -> b }"))
        assertEquals(emptyList<DotFinding>(), findings("{ a -- b -> c }"))
    }
}
