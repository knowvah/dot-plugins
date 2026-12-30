package com.knowvah.dot.lang.model

import com.intellij.openapi.command.WriteCommandAction
import com.intellij.psi.PsiDocumentManager
import com.intellij.testFramework.fixtures.BasePlatformTestCase

// The three tables are those of `packages/language/src/model.test.ts`, written out by a script.

private val KIND_CASES = listOf(
    Triple("digraph { }", "digraph", false),
    Triple("graph { }", "graph", false),
    Triple("strict digraph G { }", "digraph", true),
    Triple("STRICT Graph { }", "graph", true),
    Triple("DiGraph", "digraph", false),
    Triple("strict { }", null, true),
    Triple("", null, false),
    Triple("// only a comment", null, false),
    Triple("{ a -> b }", null, false),
    Triple("foo graph { }", "graph", false),
)

private val PLACE_CASES = listOf(
    "graph { subgraph cluster_x { color=red } subgraph s { rank=same } node [shape=box] a -- b [dir=both] }" to listOf("cluster", "subgraph", "node", "edge"),
    "digraph { rankdir=LR; graph [bgcolor=white] }" to listOf("graph", "graph"),
    "digraph { node [a=b]; edge [c=d]; e [f=g]; h -> i [j=k] }" to listOf("node", "edge", "node", "edge"),
    "digraph { subgraph cluster_a { graph [a=b]; node [c=d]; edge [e=f]; g [h=i] } }" to listOf("cluster", "node", "edge", "node"),
    "digraph { subgraph s { graph [a=b]; c=d } }" to listOf("subgraph", "subgraph"),
    "digraph { { a=b } subgraph { c=d } }" to listOf("subgraph", "subgraph"),
    "digraph { subgraph CLUSTER_A { a=b } subgraph Cluster { c=d } subgraph \"cluster 1\" { e=f } }" to listOf("cluster", "cluster", "cluster"),
    "digraph { subgraph a_cluster { a=b } subgraph clust { c=d } }" to listOf("subgraph", "subgraph"),
    "digraph { subgraph cluster_a { subgraph s { a=b } c=d } e=f }" to listOf("subgraph", "cluster", "graph"),
    "digraph { subgraph s { subgraph cluster_a { a=b } c=d } }" to listOf("cluster", "subgraph"),
    "digraph { a -> subgraph cluster_b { c=d } [e=f] }" to listOf("cluster", "edge"),
    "digraph { subgraph s { cluster=true; a=b } }" to listOf("cluster", "cluster"),
    "digraph { subgraph s { a=b; graph [cluster=YES] } }" to listOf("cluster", "cluster"),
    "digraph { subgraph s { cluster=1 } subgraph t { cluster=0 } subgraph u { cluster=no } }" to listOf("cluster", "subgraph", "subgraph"),
    "digraph { subgraph s { cluster=true; cluster=false } subgraph t { cluster=maybe } }" to listOf("subgraph", "subgraph", "subgraph"),
    "digraph { subgraph cluster_a { cluster=false } }" to listOf("cluster"),
    "digraph { subgraph s { subgraph t { cluster=true } a=b } node [cluster=true] }" to listOf("cluster", "subgraph", "node"),
    "digraph { cluster=true; a=b }" to listOf("graph", "graph"),
    "digraph { graph x = [a=b] node y = [c=d] }" to listOf("graph", "node"),
)

private val CLUSTER_CASES = listOf(
    "digraph { subgraph cluster_a { x } subgraph s { y } { z } }" to listOf("subgraph cluster_a { x }"),
    "digraph { subgraph s { cluster=true } subgraph t { cluster=false } }" to listOf("subgraph s { cluster=true }"),
    "digraph { subgraph cluster_a { subgraph CLUSTER_B { } } }" to listOf("subgraph cluster_a { subgraph CLUSTER_B { } }", "subgraph CLUSTER_B { }"),
    "digraph { a -> subgraph cluster_b { c } }" to listOf("subgraph cluster_b { c }"),
    "digraph { subgraph cluster_a" to listOf("subgraph cluster_a"),
    "digraph { subgraph s" to emptyList(),
    "digraph cluster_g { a }" to emptyList(),
)

/** The cases of `packages/language/src/model.test.ts`, asked of the model of a file in the IDE. */
class DotModelTest : BasePlatformTestCase() {
    private var files = 0

    private fun model(text: String): DotModel = DotModel.of(myFixture.configureByText("m${files++}.dot", text))

    /** A site as `place name=value@valueStart`, or `place name` when it has no value. */
    private fun sites(text: String): List<String> = model(text).sites.map { site ->
        assertTrue(site.nameEnd > site.nameStart)
        "${site.place.id} ${site.name}" + (site.valueStart?.let { "=${site.value}@$it" } ?: "")
    }

    private fun nodes(text: String): List<String> = model(text).nodes.map { "${it.name}@${it.start}" }

    fun testTheGraphKind() {
        val found = KIND_CASES.map { (text, _, _) -> model(text).let { Triple(text, it.kind?.keyword, it.strict) } }

        assertEquals(KIND_CASES, found)
    }

    fun testThePlacesOfAttributeSites() {
        assertEquals(PLACE_CASES, PLACE_CASES.map { (text, _) -> text to model(text).sites.map { it.place.id } })
        assertEquals(19, PLACE_CASES.size)
    }

    fun testASiteHasTheNameAndTheValueAsTextWithTheRangeOfEach() {
        assertEquals(
            listOf(
                AttributeSite("label", 13, 18, "x y", 19, 24, DotPlace.NODE),
                AttributeSite("shape", 26, 33, "box", 34, 37, DotPlace.NODE),
            ),
            model("digraph { a [label=\"x y\", \"shape\"=box] }").sites,
        )
    }

    fun testAnHtmlValueHasNoTextAndAMissingValueNoRange() {
        val found = model("digraph { a [label=<b>, color=, shape] }").sites.map { listOf(it.name, it.value, it.valueStart, it.valueEnd) }

        assertEquals(listOf(listOf("label", null, 19, 22), listOf("color", null, null, null), listOf("shape", null, null, null)), found)
    }

    fun testSitesOfJoinedStringsOfEveryListAndInTheOrderOfTheText() {
        assertEquals(listOf("graph label=ab@18"), sites("digraph { label = \"a\" + \"b\" }"))
        assertEquals(listOf("edge c=d@20", "edge e=f@24", "edge g=h@29", "edge i=j@35"), sites("digraph { a -> b [c=d e=f; g=h] [i=j] }"))
        assertEquals(emptyList<String>(), sites("digraph { { a } [b=c] }"))
        val starts = model("digraph { a=b; subgraph s { c=d; e [f=g] } h -> { i=j } [k=l]; m=n }").sites.map { it.nameStart }
        assertEquals(starts.sorted(), starts)
        assertEquals(6, starts.size)
    }

    fun testNodesCountAAndQuotedAAsOneNodeAndCoverTheIdOnly() {
        val text = "digraph { a -> \"a\" -> A }"
        val model = model(text)
        fun written(name: String) = model.nodes.filter { it.name == name }.map { text.substring(it.start, it.end) }

        assertEquals(listOf(listOf("a", "\"a\""), listOf("A")), listOf(written("a"), written("A")))
        assertEquals(3, model.nodes.size)
        assertEquals(
            listOf(NodeOccurrence("a", 10, 11, false), NodeOccurrence("b", 17, 18, false)),
            model("digraph { a:n -> b:s:w }").nodes,
        )
    }

    fun testNodesAreFoundAtAnyDepthAndAreNoOtherNames() {
        assertEquals(
            listOf("a@10", "b@13", "c@16", "d@25", "e@32", "f@34", "g@39", "h@46", "i@62", "j@67"),
            nodes("digraph { a; b, c [x=y]; d -> { e f -> g } -> h; subgraph s { i; { j } } }"),
        )
        assertEquals(listOf("e@69"), nodes("digraph G { subgraph s { } subgraph cluster_c { } a = b; node [c=d]; e [f=g] }"))
        assertEquals(listOf("1@10", "-2.5@15", "1@23"), nodes("digraph { 1 -> -2.5 -> 1 }"))
    }

    fun testNodesOfJoinedStringsAndOfHtml() {
        val text = "digraph { \"a\" + \"b\" -> ab }"
        val joined = model(text).nodes

        assertEquals(listOf("ab", "ab"), joined.map { it.name })
        assertEquals("\"a\" + \"b\"", text.substring(joined[0].start, joined[0].end))
        assertEquals(
            listOf(NodeOccurrence("<b>", 10, 13, true), NodeOccurrence("<b>", 17, 22, false)),
            model("digraph { <b> -> \"<b>\" }").nodes,
        )
    }

    fun testEdgeOperatorsAreListedWithTheirRangesAtAnyDepth() {
        assertEquals(
            listOf(EdgeOperator("->", 12, 14), EdgeOperator("--", 17, 19), EdgeOperator("--", 36, 38), EdgeOperator("->", 43, 45)),
            model("digraph { a -> b -- c; subgraph { d -- e } -> f }").edgeOps,
        )
        assertEquals(emptyList<EdgeOperator>(), model("graph { a; b }").edgeOps)
    }

    fun testATextWithSyntaxErrorsStillGivesWhatParsed() {
        val text = "digraph { a -> ; b [color=red] @ c -> d [x= }"
        val model = model(text)

        assertEquals(text, model.text)
        assertEquals(listOf("a", "b", "c", "d"), model.nodes.map { it.name })
        assertEquals(listOf("node color=red@26", "edge x"), sites(text))
        assertEquals(2, model.edgeOps.size)
    }

    fun testATextWithoutAGraphOrABodyHasNothing() {
        val none = model("a -> b [c=d]")
        assertEquals(listOf(null, false, 0, 0, 0), listOf(none.kind, none.strict, none.sites.size, none.nodes.size, none.edgeOps.size))
        val headless = model("digraph { a -> subgraph s; b [c=d] }")
        assertEquals(listOf("a", "b"), headless.nodes.map { it.name })
        assertEquals(listOf("node c=d@32"), sites("digraph { a -> subgraph s; b [c=d] }"))
    }

    fun testAStringWithoutItsEndIsTheLastNameOrValue() {
        assertEquals(listOf("label", "abc"), model("digraph { a [label=\"abc").sites[0].let { listOf(it.name, it.value) })
        assertEquals(listOf(NodeOccurrence("abc", 10, 14, false)), model("digraph { \"abc").nodes)
    }

    fun testClusters() {
        val found = CLUSTER_CASES.map { (text, _) -> text to model(text).clusters.sortedBy { it.startOffset }.map { it.text } }

        assertEquals(CLUSTER_CASES, found)
    }

    fun testTheModelIsKeptUntilTheFileChanges() {
        val file = myFixture.configureByText("kept.dot", "digraph { a -> b }")
        val first = DotModel.of(file)

        assertSame(first, DotModel.of(file))

        WriteCommandAction.runWriteCommandAction(project) { myFixture.editor.document.insertString(10, "c -> ") }
        PsiDocumentManager.getInstance(project).commitAllDocuments()
        val second = DotModel.of(file)

        assertNotSame(first, second)
        assertEquals(listOf("c", "a", "b"), second.nodes.map { it.name })
    }
}
