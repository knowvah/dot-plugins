package com.knowvah.dot.inspections

import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.DotTable

// The case tables of `packages/language/src/diagnostics.test.ts`, written out by a script.

/** `text to the message, or null when the attribute fits` */
private val PLACE_CASES: List<Pair<String, String?>> = listOf(
    "digraph { rankdir=LR }" to null,
    "digraph { graph [rankdir=LR] }" to null,
    "digraph { shape=box }" to "\"shape\" does not apply to a graph. It applies to: node.",
    "digraph { rank=same }" to "\"rank\" does not apply to a graph. It applies to: subgraph.",
    "digraph { subgraph cluster_a { pencolor=red } }" to null,
    "digraph { subgraph cluster_a { rank=same } }" to null,
    "digraph { subgraph cluster_a { rankdir=LR } }" to "\"rankdir\" does not apply to a cluster. It applies to: graph.",
    "digraph { subgraph s { rank=same } }" to null,
    "digraph { subgraph s { rankdir=LR } }" to null,
    "digraph { subgraph s { pencolor=red } }" to null,
    "digraph { { shape=box } }" to "\"shape\" does not apply to a subgraph. It applies to: node.",
    "digraph { node [shape=box] }" to null,
    "digraph { a [arrowhead=dot] }" to "\"arrowhead\" does not apply to a node. It applies to: edge.",
    "digraph { a -> b [arrowhead=dot] }" to null,
    "digraph { edge [shape=box] }" to "\"shape\" does not apply to an edge. It applies to: node.",
    "digraph { a [bgcolor=white] }" to "\"bgcolor\" does not apply to a node. It applies to: graph, cluster.",
)

/** `the attribute as written to whether it is reported` */
private val VALUE_CASES = listOf(
    "digraph { rankdir=LR }" to false,
    "digraph { rankdir=lr }" to false,
    "digraph { rankdir=\"L\" + \"R\" }" to false,
    "digraph { rankdir=LRX }" to true,
    "digraph { rankdir=\" LR\" }" to true,
    "digraph { rankdir=\"\" }" to false,
    "digraph { rankdir=<LRX> }" to false,
    "digraph { a [shape=box] }" to false,
    "digraph { a [shape=Mrecord] }" to false,
    "digraph { a [shape=MRECORD] }" to false,
    "digraph { a [shape=blob] }" to true,
    "digraph { a [style=anything, label=anything, width=wide] }" to false,
    "digraph { center=true }" to false,
    "digraph { center=FALSE }" to false,
    "digraph { center=Yes }" to false,
    "digraph { center=no }" to false,
    "digraph { center=0 }" to false,
    "digraph { center=12 }" to false,
    "digraph { center=-1 }" to false,
    "digraph { center=\"+1\" }" to false,
    "digraph { center=maybe }" to true,
    "digraph { center=1.5 }" to true,
    "digraph { center=\"1x\" }" to true,
    "digraph { a [fixedsize=shape] }" to false,
    "digraph { a [fixedsize=yes] }" to false,
    "digraph { a [fixedsize=1] }" to false,
    "digraph { a [fixedsize=wide] }" to true,
    "digraph { splines=ortho }" to false,
    "digraph { splines=0 }" to false,
    "digraph { splines=orthogonal }" to true,
    "digraph { a -> b [dir=yes] }" to true,
    "digraph { a -> b [dir=1] }" to true,
)

/** `the value as written to whether it is reported`, for an attribute of each of the two colour types. */
private val COLOR_CASES = listOf(
    "crimson" to false,
    "CRIMSON" to false,
    "transparent" to false,
    "\"#2e8b57\"" to false,
    "\"#ff8c0080\"" to false,
    "\"#f80\"" to false,
    "\"0.6 0.9 0.8\"" to false,
    "\"0.3,0.4,1\"" to false,
    "\"/svg/purple\"" to false,
    "\"/nope\"" to false,
    "\"//nope\"" to false,
    "\"red:blue\"" to false,
    "\"red;0.3:blue\"" to false,
    "\"red:\"" to false,
    "\"\"" to false,
    "<red>" to false,
    "nope" to true,
    "\"#12345\"" to true,
    "\"0.5 0.5\"" to true,
    "\"red:nope\"" to true,
    "\"nope;0.5:red\"" to true,
    "3" to true,
)

/** The rules of the four attribute checks, on the cases of the TypeScript test. They take a model and give data. */
class DotChecksTest : BasePlatformTestCase() {
    private fun model(text: String): DotModel = DotModel.of(myFixture.configureByText("checks.dot", text))

    /** Each finding as `"the text of its range"`, and ` => fix` when it has one. */
    private fun lines(text: String, rule: (DotModel) -> List<DotFinding>): List<String> = rule(model(text)).map { found ->
        val covered = "\"${text.substring(found.start, found.end)}\""
        if (found.fix == null) covered else "$covered => ${found.fix.text}"
    }

    // Unknown attributes

    fun testAnUnknownAttributeHasTheNearestNameAsItsFix() {
        assertEquals(
            listOf(DotFinding(13, 19, "Unknown attribute \"colour\".", DotTextFix("Change to \"color\"", "color"))),
            unknownAttributeFindings(model("digraph { a [colour=red] }")),
        )
    }

    fun testUnknownAttributesGiveTheFixesOfTheTypeScriptCheck() {
        val cases = listOf(
            "digraph { a [widht=1] }" to listOf("\"widht\" => width"),
            "digraph { Label=x }" to listOf("\"Label\" => label"),
            "digraph { a [url=x] }" to listOf("\"url\" => URL"),
            "digraph { a [\"colour\"=red] }" to listOf("\"\"colour\"\" => color"),
            "digraph { a [tooltipText=x] }" to listOf("\"tooltipText\""),
            "digraph { a [colour=red]; b [colour=blue] }" to listOf("\"colour\" => color", "\"colour\" => color"),
            "digraph { a [colour=notacolor, shap=blob] }" to listOf("\"colour\" => color", "\"shap\" => shape"),
        )

        assertEquals(cases.toMap(), cases.associate { (text) -> text to lines(text, ::unknownAttributeFindings) })
    }

    fun testATieIsBrokenByTheOrderOfTheTable() {
        val names = DotTable.shared.attributes.map { it.name }

        assertTrue(names.indexOf("len") < names.indexOf("lp"))
        assertEquals(listOf("\"le\" => len"), lines("digraph { a [le=1] }", ::unknownAttributeFindings))
    }

    fun testAnUnknownAttributeIsNeitherMisplacedNorChecked() {
        val model = model("digraph { a [colour=notacolor, shap=blob] }")

        assertEquals(emptyList<DotFinding>(), misplacedAttributeFindings(model) + invalidValueFindings(model) + invalidColorFindings(model))
    }

    // Misplaced attributes

    fun testAMisplacedAttributeIsReportedOnItsNameAndSaysWhereItApplies() {
        assertEquals(
            listOf(DotFinding(13, 22, "\"arrowhead\" does not apply to a node. It applies to: edge.")),
            misplacedAttributeFindings(model("digraph { a [arrowhead=dot] }")),
        )
    }

    fun testEveryPlaceCaseGivesTheMessageOfTheTypeScriptCheck() {
        assertEquals(
            PLACE_CASES.associate { (text, message) -> text to listOfNotNull(message) },
            PLACE_CASES.associate { (text) -> text to misplacedAttributeFindings(model(text)).map { it.message } },
        )
    }

    // Invalid values

    fun testAnInvalidValueIsReportedOnTheValueQuotesIncluded() {
        assertEquals(
            listOf(DotFinding(18, 28, "\"sideways\" is not a value of rankdir.")),
            invalidValueFindings(model("digraph { rankdir=\"sideways\" }")),
        )
    }

    fun testEveryValueCaseIsReportedAsInTheTypeScriptCheck() {
        assertEquals(VALUE_CASES.toMap(), VALUE_CASES.associate { (text) -> text to invalidValueFindings(model(text)).isNotEmpty() })
        assertTrue(VALUE_CASES.all { (text) -> invalidValueFindings(model(text)).size <= 1 })
    }

    // Invalid colours

    fun testAnInvalidColourIsReportedOnTheValueAndNamesTheFirstBadColour() {
        assertEquals(
            listOf(DotFinding(19, 38, "\"nope\" is not a color.")),
            invalidColorFindings(model("digraph { a [color=\"red:nope:alsonope\"] }")),
        )
    }

    fun testEveryColourCaseIsReportedAsInTheTypeScriptCheck() {
        for (name in listOf("color", "fontcolor")) {
            val found = COLOR_CASES.associate { (written) -> written to invalidColorFindings(model("digraph { a [$name=$written] }")).size }
            assertEquals(name, COLOR_CASES.associate { (written, reported) -> written to if (reported) 1 else 0 }, found)
        }
    }

    fun testOnlyAttributesOfTheTwoColourTypesAreCheckedAsColours() {
        val typed = DotTable.shared.attributes.filter { it.type == "color" || it.type == "colorList" }.map { it.name }
        val model = model("digraph { a [label=nope, colorscheme=nope] }")

        assertEquals(listOf("bgcolor", "color", "fillcolor", "fontcolor", "labelfontcolor", "pencolor"), typed)
        assertEquals(emptyList<DotFinding>(), invalidColorFindings(model) + invalidValueFindings(model))
    }

    fun testColoursAreNotCheckedWhenAColorschemeIsSetAnywhere() {
        fun count(text: String) = invalidColorFindings(model(text)).size

        assertEquals(2, count("digraph { a [color=nope]; b [color=3] }"))
        assertEquals(0, count("digraph { a [color=nope]; b [color=3]; edge [colorscheme=blues9] }"))
        assertEquals(0, count("digraph { a [color=nope]; subgraph s { colorscheme=\"\" } }"))
    }

    // Together

    fun testAMisplacedAttributeAndItsBadValueAreBothReported() {
        val text = "digraph { a [bgcolor=nope, rankdir=sideways] }"

        assertEquals(listOf("\"bgcolor\"", "\"rankdir\""), lines(text, ::misplacedAttributeFindings))
        assertEquals(listOf("\"nope\""), lines(text, ::invalidColorFindings))
        assertEquals(listOf("\"sideways\""), lines(text, ::invalidValueFindings))
    }

    fun testNothingIsFoundInAnEmptyTextOrAfterTheGraph() {
        for (text in listOf("", "digraph { a -> b }\ndigraph { c -- d [colour=x] }")) {
            val model = model(text)
            val found = unknownAttributeFindings(model) + misplacedAttributeFindings(model) + invalidValueFindings(model) + invalidColorFindings(model)
            assertEquals(text, emptyList<DotFinding>(), found)
        }
    }
}
