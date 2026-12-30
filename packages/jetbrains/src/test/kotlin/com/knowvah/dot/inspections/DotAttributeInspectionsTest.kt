package com.knowvah.dot.inspections

import com.intellij.codeInsight.daemon.impl.HighlightInfo
import com.intellij.codeInspection.LocalInspectionEP
import com.intellij.codeInspection.LocalInspectionTool
import com.intellij.codeInspection.ex.LocalInspectionToolWrapper
import com.intellij.lang.annotation.HighlightSeverity
import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.lang.FixtureCase

private const val UNKNOWN = "unknown-attribute"

/** `(short name, name in the settings, level)` of the four, as D6 sets them. */
private val REGISTERED = listOf(
    Triple("DotUnknownAttribute", "Unknown attribute", "WEAK WARNING"),
    Triple("DotMisplacedAttribute", "Attribute on the wrong element", "WEAK WARNING"),
    Triple("DotInvalidValue", "Invalid attribute value", "WARNING"),
    Triple("DotInvalidColor", "Invalid color", "WARNING"),
)

/** The five inspections together, as `plugin.xml` registers them, on every case the TypeScript checks wrote. */
class DotAttributeInspectionsTest : BasePlatformTestCase() {
    private val unknown = DotUnknownAttributeInspection()
    private val others: List<LocalInspectionTool> =
        listOf(DotEdgeOperatorInspection(), DotMisplacedAttributeInspection(), DotInvalidValueInspection(), DotInvalidColorInspection())
    private val all = others + unknown
    private val codes = all.map { SharedDiagnostics.codeOf(it.shortName) }.toSet()

    /** A case with `unknownAttributes: false` runs with that inspection off: the profile is the switch here. */
    private fun toolsFor(case: FixtureCase) = if (SharedDiagnostics.unknownAttributes(case)) all else others

    private fun codesFor(case: FixtureCase) = toolsFor(case).map { SharedDiagnostics.codeOf(it.shortName) }.toSet()

    fun testTheFiveInspectionsHaveTheCodesOfTheSharedMessages() {
        assertEquals(setOf("edge-operator", UNKNOWN, "misplaced-attribute", "invalid-value", "invalid-color"), codes)
    }

    fun testEverySharedCaseShowsExactlyTheProblemsTheTypeScriptChecksGive() {
        val cases = SharedDiagnostics.cases
        val expected = cases.associate { it.name to SharedDiagnostics.expected(it, codesFor(it)) }

        for (case in cases) assertEquals(case.name, expected[case.name], SharedDiagnostics.found(myFixture, case, toolsFor(case)))
        assertEquals(codes + SharedDiagnostics.SYNTAX, expected.values.flatten().map { it.code }.toSet())
        assertEquals(1, cases.count { !SharedDiagnostics.unknownAttributes(it) })
        assertTrue(cases.size >= 25)
    }

    fun testEveryFixOfASharedCaseGivesTheTextTheTypeScriptFixGives() {
        for (case in SharedDiagnostics.cases) {
            val expected = SharedDiagnostics.expectedFixedTexts(case, codesFor(case))
            assertEquals(case.name, expected, SharedDiagnostics.fixedTexts(myFixture, case, toolsFor(case)))
        }
    }

    fun testTheFixOfAnUnknownAttributeWritesTheNearestName() {
        myFixture.enableInspections(*all.toTypedArray())
        myFixture.configureByText("a.dot", "digraph { a [col<caret>our=red] }")

        val fix = myFixture.findSingleIntention("Change to \"color\"")
        assertEquals("digraph { a [color=red] }", myFixture.getIntentionPreviewText(fix))
        myFixture.launchAction(fix)

        myFixture.checkResult("digraph { a [color=red] }")
        assertEquals(emptyList<HighlightInfo>(), myFixture.doHighlighting(HighlightSeverity.WEAK_WARNING))
    }

    fun testBooleanSpellingsAnyLetterCaseAndAColorschemeGiveNoProblem() {
        myFixture.enableInspections(*all.toTypedArray())
        val texts = listOf(
            "digraph { center=yes; a [shape=BOX, color=\"#ff000080\"] }",
            "digraph { node [colorscheme=blues9]; a [color=3, fillcolor=nope] }",
        )

        for (text in texts) {
            myFixture.configureByText("ok.dot", text)
            assertEquals(text, emptyList<HighlightInfo>(), myFixture.doHighlighting(HighlightSeverity.WEAK_WARNING))
        }
    }

    fun testWithTheInspectionsOffThereIsNoProblem() {
        myFixture.configureByText("a.dot", "digraph { a [colour=red, arrowhead=dot, shape=blob, color=nope] }")

        assertEquals(emptyList<HighlightInfo>(), myFixture.doHighlighting(HighlightSeverity.WEAK_WARNING))
    }

    fun testTheLevelsAreThoseOfTheDecision() {
        myFixture.enableInspections(*all.toTypedArray())
        myFixture.configureByText("a.dot", "digraph { a [colour=red, arrowhead=dot, shape=blob, color=nope] }")

        val levels = myFixture.doHighlighting(HighlightSeverity.WEAK_WARNING).associate { it.text to it.severity }

        assertEquals(
            mapOf(
                "colour" to HighlightSeverity.WEAK_WARNING,
                "arrowhead" to HighlightSeverity.WEAK_WARNING,
                "blob" to HighlightSeverity.WARNING,
                "nope" to HighlightSeverity.WARNING,
            ),
            levels,
        )
    }

    fun testTheFourAreRegisteredUnderDotAtTheirLevelsWithADescription() {
        for ((shortName, displayName, level) in REGISTERED) {
            val entry = LocalInspectionEP.LOCAL_INSPECTION.extensionList.single { it.shortName == shortName }

            assertEquals(
                listOf("KnowvahDOT", "DOT", displayName, level, true, "com.knowvah.dot.inspections.${shortName}Inspection"),
                listOf(entry.language, entry.groupDisplayName, entry.displayName, entry.level, entry.enabledByDefault, entry.implementationClass),
            )
            val description = LocalInspectionToolWrapper(entry).loadDescription().orEmpty()
            assertTrue(shortName, description.startsWith("<html>") && description.contains("Reports"))
        }
    }
}
