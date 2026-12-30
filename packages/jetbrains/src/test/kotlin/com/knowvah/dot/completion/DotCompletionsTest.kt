package com.knowvah.dot.completion

import com.intellij.lang.PsiBuilderFactory
import com.intellij.testFramework.ParsingTestCase
import com.knowvah.dot.lang.SharedFixtures.CARET
import com.knowvah.dot.lang.DotParserDefinition
import com.knowvah.dot.lang.SharedFixtures
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.DotTable

// The case tables of `packages/language/src/completion.test.ts`, written out by a script.

/** `source to the kinds offered`: what kind of thing fits where. An empty list is nothing at all. */
private val KIND_CASES: List<Pair<String, List<String>>> = listOf(
    "<caret>" to listOf("keyword"),
    "  <caret>digraph { }" to listOf("keyword"),
    "strict <caret>" to listOf("keyword"),
    "strict graph <caret>" to emptyList(),
    "digraph G <caret>" to emptyList(),
    "digraph { } <caret>" to emptyList(),
    "digraph { a } junk { <caret>" to emptyList(),
    "foo <caret>" to emptyList(),
    "digraph { <caret> }" to listOf("keyword", "attribute"),
    "digraph { a; <caret> }" to listOf("keyword", "attribute", "node"),
    "digraph { a <caret> }" to listOf("keyword", "attribute", "node"),
    "digraph { a -> b <caret> }" to listOf("keyword", "attribute", "node"),
    "digraph { a [shape=box] <caret> }" to listOf("keyword", "attribute", "node"),
    "digraph { a { b } <caret> }" to listOf("keyword", "attribute", "node"),
    "digraph { rankdir=LR <caret> }" to listOf("keyword", "attribute"),
    "digraph { a, <caret> }" to listOf("keyword", "attribute", "node"),
    "digraph { a -> <caret> }" to listOf("node"),
    "graph { a -- <caret> }" to listOf("node"),
    "digraph { a:<caret> }" to listOf("compass"),
    "digraph { a:p:<caret> }" to listOf("compass"),
    "digraph { rankdir=<caret> }" to listOf("value"),
    "digraph { rankdir = L<caret> }" to listOf("value"),
    "digraph { a [<caret>] }" to listOf("attribute"),
    "digraph { a [shape=box; <caret>] }" to listOf("attribute"),
    "digraph { a [shape=\"box\" <caret>] }" to listOf("attribute"),
    "digraph { a [shape=<caret>] }" to listOf("value"),
    "digraph { a [shape <caret>] }" to emptyList(),
    "digraph { a [shape=box] [<caret>] }" to listOf("attribute"),
    "digraph { a [label=<caret>] }" to emptyList(),
    "digraph { a [shape=box\n } <caret>" to emptyList(),
    "digraph { subgraph s { a [shape=box\n } <caret>" to listOf("keyword", "attribute", "node"),
    "digraph { a [nosuch=<caret>] }" to emptyList(),
    "digraph { a [=<caret>] }" to emptyList(),
    "digraph { =<caret> }" to emptyList(),
    "digraph { node <caret> }" to emptyList(),
    "digraph { edge <caret> }" to emptyList(),
    "digraph { graph <caret> }" to emptyList(),
    "digraph { subgraph <caret> }" to emptyList(),
    "digraph { subgraph s <caret> }" to emptyList(),
    "digraph { subgraph s { <caret> } }" to listOf("keyword", "attribute"),
    "digraph { \"a\" + <caret> }" to emptyList(),
    "digraph { a -<caret>> b }" to emptyList(),
    "digraph { a // b <caret>\n}" to emptyList(),
    "digraph { a // b\n<caret>}" to listOf("keyword", "attribute", "node"),
    "digraph { # b<caret>\n}" to emptyList(),
    "digraph { /* b <caret>*/ }" to emptyList(),
    "digraph { /* b */<caret> }" to listOf("keyword", "attribute"),
    "digraph { /* b <caret>" to emptyList(),
    "digraph { a [label=<b<caret>>] }" to emptyList(),
    "digraph { a [label=<b><caret>] }" to listOf("attribute"),
    "digraph { a [label=<b<caret>" to emptyList(),
    "digraph { \"a<caret>\" }" to emptyList(),
    "digraph { \"a\"<caret> }" to listOf("keyword", "attribute"),
    "digraph { a -> \"b<caret>" to emptyList(),
    "digraph { a [color=\"<caret>\"] }" to listOf("value"),
    "digraph { a [color=\"re<caret>" to listOf("value"),
    "digraph { a [label=\"<caret>\"] }" to emptyList(),
)

/** `(source, an attribute offered, an attribute not offered)` */
private val ATTRIBUTE_CASES = listOf(
    Triple("digraph { a [<caret>] }", "shape", "arrowhead"),
    Triple("digraph { a -> b c [<caret>] }", "shape", "arrowhead"),
    Triple("digraph { a -> b; c [<caret>] }", "shape", "arrowhead"),
    Triple("digraph { a -> b [color=red] c [<caret>] }", "shape", "arrowhead"),
    Triple("digraph { a -> b { c } [<caret>] }", "shape", "arrowhead"),
    Triple("digraph { node [<caret>] }", "shape", "arrowhead"),
    Triple("digraph { a -> b [<caret>] }", "arrowhead", "shape"),
    Triple("digraph { a -> b [color=red] [<caret>] }", "arrowhead", "shape"),
    Triple("digraph { a -> b:n [<caret>] }", "arrowhead", "shape"),
    Triple("digraph { a -> { b c } [<caret>] }", "arrowhead", "shape"),
    Triple("digraph { a -> subgraph s { b } [<caret>] }", "arrowhead", "shape"),
    Triple("digraph { a -> subgraph { b } [<caret>] }", "arrowhead", "shape"),
    Triple("digraph { a -> \"b\" + \"c\" [<caret>] }", "arrowhead", "shape"),
    Triple("digraph { edge [<caret>] }", "arrowhead", "shape"),
    Triple("digraph { a -> b; edge [x=y, <caret>] }", "arrowhead", "shape"),
    Triple("digraph { graph [<caret>] }", "rankdir", "shape"),
    Triple("digraph { <caret> }", "rankdir", "shape"),
    Triple("digraph { a [shape=box\n <caret> }", "shape", "rankdir"),
    Triple("digraph { a [shape=box\n node [<caret>", "shape", "rankdir"),
    Triple("digraph { a [shape=box\n b -> c [<caret>", "arrowhead", "rankdir"),
    Triple("digraph { subgraph cluster_a { <caret> } }", "pencolor", "rankdir"),
    Triple("digraph { subgraph \"Cluster A\" { graph [<caret>] } }", "pencolor", "rankdir"),
    Triple("digraph { subgraph cluster_a { a } <caret> }", "rankdir", "pencolor"),
    Triple("digraph { subgraph s { <caret> } }", "rankdir", "shape"),
    Triple("digraph { subgraph s { <caret> } }", "pencolor", "arrowhead"),
    Triple("digraph { subgraph s { <caret> } }", "rank", "arrowhead"),
    Triple("digraph { { graph [<caret>] } }", "rank", "shape"),
    Triple("digraph { subgraph cluster_a { { <caret> } } }", "rankdir", "shape"),
    Triple("digraph { subgraph cluster_a { node [<caret>] } }", "shape", "pencolor"),
    Triple("digraph { cluster_a { <caret> } }", "rankdir", "shape"),
)

private val STATEMENT_KEYWORDS = listOf("node", "edge", "graph", "subgraph")
private val COMPASS = listOf("n", "ne", "e", "se", "s", "sw", "w", "nw", "c", "_")
private val FILE_START = listOf("strict", "graph", "digraph")

/**
 * The rule that says what fits at a cursor, on the cases of the TypeScript test and the shared fixtures. No
 * editor and no file: the text is parsed only for the names of its nodes.
 */
class DotCompletionsTest : ParsingTestCase("", "gv", DotParserDefinition()) {
    private val table = DotTable.shared

    override fun getTestDataPath(): String = SharedFixtures.root.toString()

    private fun completions(text: String, offset: Int): List<DotCompletion> = completionsAt(text, offset) {
        val definition = DotParserDefinition()
        val builder = PsiBuilderFactory.getInstance().createBuilder(definition, definition.createLexer(null), text)
        DotModel.read(definition.createParser(null).parse(definition.fileNodeType, builder), text).nodes
    }

    /** The completions at the `<caret>` of [source]. */
    private fun at(source: String): List<DotCompletion> {
        val offset = source.indexOf(CARET)
        assertTrue(source, offset >= 0)
        return completions(source.replace(CARET, ""), offset)
    }

    private fun labels(source: String, kind: CompletionKind? = null): List<String> =
        at(source).filter { kind == null || it.kind == kind }.map { it.label }

    private fun kinds(source: String): List<String> = at(source).map { it.kind.id }.distinct()

    fun testEveryPlaceOffersTheKindsTheTypeScriptRuleOffers() {
        assertEquals(KIND_CASES.toMap(), KIND_CASES.associate { (source) -> source to kinds(source) })
        assertEquals(listOf("keyword", "attribute", "value", "node", "compass"), CompletionKind.entries.map { it.id })
    }

    fun testEverySharedCaseGivesItsLabelsEachOnce() {
        val shared = SharedFixtures.cases("completion")
        assertTrue(shared.size >= 12)

        for (case in shared) {
            val found = completions(case.text, checkNotNull(case.caret) { case.name }).map { it.label }
            assertEquals(case.name, found.distinct(), found)
            assertEquals(case.name, case.expected.asJsonObject["labels"].asJsonArray.map { it.asString }.sorted(), found.sorted())
        }
    }

    // Keywords

    fun testTheFileStartsWithThreeKeywordsAndTwoFollowStrict() {
        assertEquals(FILE_START, labels("<caret>"))
        assertEquals(FILE_START, labels("// a comment\n<caret>"))
        assertEquals(FILE_START, labels("dig<caret>"))
        assertEquals(listOf("graph", "digraph"), labels("strict <caret>"))
        assertEquals(listOf("graph", "digraph"), labels("STRICT di<caret>"))
    }

    fun testAStatementStartsWithFourKeywords() {
        assertEquals(STATEMENT_KEYWORDS, labels("digraph { <caret> }", CompletionKind.KEYWORD))
        assertEquals(STATEMENT_KEYWORDS, labels("digraph { subgraph s { a; no<caret> } }", CompletionKind.KEYWORD))
    }

    // Attributes

    fun testTheListOfAnEdgeOffersEveryAttributeOfEdgesAndNoOther() {
        val found = labels("digraph { a -> b [<caret>] }")
        val ofEdges = table.attributes.filter { info -> info.appliesTo.any { it.id == "edge" } }.map { it.name }

        assertTrue(found.size > 40)
        assertEquals(ofEdges, found)
        assertTrue("arrowhead" in found && "rankdir" !in found)
    }

    fun testEveryAttributeCaseOffersTheOneAndNotTheOther() {
        for ((source, offered, notOffered) in ATTRIBUTE_CASES) {
            val found = labels(source, CompletionKind.ATTRIBUTE)
            assertTrue("$source offers $offered", offered in found)
            assertFalse("$source does not offer $notOffered", notOffered in found)
        }
    }

    // Values

    fun testShapeOffersThe63Shapes() {
        val found = at("digraph { a [shape=<caret>] }")

        assertEquals(63, found.size)
        assertEquals(table.shapes, found.map { it.label })
        assertEquals(listOf("value"), kinds("digraph { a [shape=<caret>] }"))
    }

    fun testEveryAttributeOffersItsValuesInAListAndInABody() {
        val colors = table.x11.keys.toList()
        val cases = listOf(
            "rankdir" to listOf("TB", "LR", "BT", "RL"),
            "center" to listOf("true", "false"),
            "dir" to listOf("forward", "back", "both", "none"),
            "arrowhead" to table.arrows,
            "arrowtail" to table.arrows,
            "style" to table.styles,
            "layout" to table.engines,
            "color" to colors,
            "fontcolor" to colors,
            "\"shape\"" to table.shapes,
            "label" to emptyList(),
            "Shape" to emptyList(),
        )

        for ((name, expected) in cases) {
            assertEquals(name, expected, labels("digraph { a [$name=<caret>] }"))
            assertEquals(name, expected, labels("digraph { $name = x<caret> }"))
        }
    }

    fun testValuesAreOfferedInsideTheQuotesOfAValueClosedOrNot() {
        assertEquals(table.shapes, labels("digraph { a [shape=\"<caret>\"] }"))
        assertEquals(table.shapes, labels("digraph { a [shape=\"bo<caret>x\"] }"))
        assertEquals(table.shapes, labels("digraph { a [shape=\"bo<caret>"))
        assertEquals(table.styles, labels("digraph { a [style=\"dashed,<caret>\"] }"))
    }

    // Nodes

    fun testEveryNodeOfTheTextIsOfferedAfterAnEdgeOperator() {
        assertEquals(
            listOf(DotCompletion("alpha", CompletionKind.NODE), DotCompletion("beta", CompletionKind.NODE)),
            at("digraph { alpha; beta; alpha -> <caret> }"),
        )
    }

    fun testTheNameBeingTypedIsLeftOutUnlessItIsWrittenElsewhereToo() {
        assertEquals(listOf("alpha", "beta"), labels("digraph { alpha; beta; alpha -> be<caret> }"))
        assertEquals(listOf("alpha", "beta"), labels("digraph { alpha; beta; alpha -> ga<caret> }"))
        assertEquals(listOf("alpha", "gamma"), labels("digraph { alpha -> <caret>gamma }"))
        assertEquals(listOf("alpha"), labels("digraph { alpha -> gam<caret>ma }"))
    }

    fun testANameIsWrittenAsItMustBeTyped() {
        val source = "digraph { \"two words\" -> <<b>x</b>> -> \"node\" -> 42 -> \"a\\\"b\" -> \"plain\" -> <caret> }"

        assertEquals(listOf("\"two words\"", "<<b>x</b>>", "\"node\"", "42", "\"a\\\"b\"", "plain"), labels(source))
    }

    fun testNodesAreFoundInABrokenTextAndInSubgraphs() {
        assertEquals(listOf("a", "b", "c", "d"), labels("digraph { a [color=red\n subgraph s { b -> c } d -> <caret>", CompletionKind.NODE))
    }

    // Compass points

    fun testTheTenCompassPointsFollowAColon() {
        assertEquals(COMPASS.map { DotCompletion(it, CompletionKind.COMPASS) }, at("digraph { a:<caret> }"))
        assertEquals(COMPASS, labels("digraph { a -> b:port:s<caret> }"))
    }

    // Nothing

    fun testNothingIsOfferedInACommentOrAnHtmlString() {
        val sources = listOf(
            "digraph { a -> b // to <caret>\n}",
            "digraph { a -> b // to<caret>",
            "digraph { a [label=<<b><caret>x</b>>] }",
            "digraph { /* <caret> */ }",
            "# <caret>",
        )

        assertEquals(sources.associateWith { emptyList<DotCompletion>() }, sources.associateWith(::at))
    }

    fun testAnOffsetOutsideTheTextIsReadAsItsEnd() {
        assertEquals(emptyList<DotCompletion>(), completions("digraph { a -> }", 99))
        assertEquals(listOf(DotCompletion("a", CompletionKind.NODE)), completions("digraph { a -> ", 99))
    }

    // What the list shows

    fun testValuesAreColoursWhenEveryOneIsAColourName() {
        assertTrue(areColors(at("digraph { a [color=<caret>] }")))
        assertFalse(areColors(at("digraph { a [style=<caret>] }")))
        assertFalse(areColors(at("digraph { a [<caret>] }")))
        assertFalse(areColors(emptyList()))
    }

    fun testTheListOpensAfterTheCharactersThatOpenItInVsCode() {
        assertEquals(setOf('=', '[', ',', ':', '>', '-'), AUTO_POPUP_CHARACTERS)
    }
}
