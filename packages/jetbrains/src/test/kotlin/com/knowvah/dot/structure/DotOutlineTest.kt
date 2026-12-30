package com.knowvah.dot.structure

import com.google.gson.JsonObject
import com.intellij.testFramework.ParsingTestCase
import com.knowvah.dot.lang.DotParserDefinition
import com.knowvah.dot.lang.SharedFixtures
import com.knowvah.dot.lang.model.parsedOf

// The case tables of `outline.test.ts` and `folding.test.ts` in `packages/language/src`, written out by a script.

/** `text to its outline as indented lines of "kind name@start"` */
private val OUTLINE_CASES: List<Pair<String, List<String>>> = listOf(
    "digraph G { }" to listOf("graph G@8"),
    "digraph { }" to listOf("graph digraph@0"),
    "strict graph { }" to listOf("graph graph@7"),
    "Strict DiGraph \"my graph\" { }" to listOf("graph my graph@15"),
    "strict { a }" to listOf("graph strict@0", "  node a@9"),
    "digraph" to listOf("graph digraph@0"),
    "" to emptyList(),
    "{ a -> b }" to emptyList(),
    "// nothing here" to emptyList(),
    "digraph { a -> b -> a; b -> c }" to listOf("graph digraph@0", "  node a@10", "  node b@15", "  node c@28"),
    "digraph { a:n -> \"b c\":p:s }" to listOf("graph digraph@0", "  node a@10", "  node b c@17"),
    "digraph { \"a\"; a; <a>; <a> }" to listOf("graph digraph@0", "  node a@10", "  node <a>@18"),
    "digraph { a [label=x]; node [shape=box]; rankdir=LR }" to listOf("graph digraph@0", "  node a@10"),
    "digraph { subgraph s { a } subgraph cluster_c { b } { c } subgraph { d } }" to listOf("graph digraph@0", "  subgraph s@19", "    node a@23", "  cluster cluster_c@36", "    node b@48", "  subgraph subgraph@52", "    node c@54", "  subgraph subgraph@58", "    node d@69"),
    "digraph { subgraph s { cluster=true; a } }" to listOf("graph digraph@0", "  cluster s@19", "    node a@37"),
    "digraph { a -> { b c } -> subgraph cluster_x { d } }" to listOf("graph digraph@0", "  node a@10", "  subgraph subgraph@15", "    node b@17", "    node c@19", "  cluster cluster_x@35", "    node d@47"),
    "digraph { subgraph cluster_a { subgraph cluster_b { x } y } }" to listOf("graph digraph@0", "  cluster cluster_a@19", "    cluster cluster_b@40", "      node x@52", "    node y@56"),
    "digraph { subgraph cluster_a { x } x; y }" to listOf("graph digraph@0", "  cluster cluster_a@19", "    node x@31", "  node y@38"),
    "digraph { x; subgraph cluster_a { x; y } }" to listOf("graph digraph@0", "  node x@10", "  cluster cluster_a@22", "    node y@37"),
    "digraph { subgraph cluster_a" to listOf("graph digraph@0", "  cluster cluster_a@19"),
    "digraph { a [color=red\n b -> c }" to listOf("graph digraph@0", "  node a@10", "  node b@24", "  node c@29"),
    "digraph { a -> ; ; b }" to listOf("graph digraph@0", "  node a@10", "  node b@19"),
    "digraph { a } digraph { b }" to listOf("graph digraph@0", "  node a@10"),
    "digraph /* why */ { a }" to listOf("graph digraph@0", "  node a@20"),
    "strict // why\n{ a }" to listOf("graph strict@0", "  node a@16"),
    "/* lead */ strict graph\n# why\n{ a }" to listOf("graph graph@18", "  node a@32"),
    "digraph G /* why */ { a }" to listOf("graph G@8", "  node a@22"),
)

/** `text to its entries as [name, the text of the range of its name, the text of its whole range]`, parents first */
private val RANGE_CASES: List<Pair<String, List<List<String>>>> = listOf(
    "/* c */ strict digraph G { a }" to listOf(listOf("G", "G", "strict digraph G { a }"), listOf("a", "a", "a")),
    "digraph" to listOf(listOf("digraph", "digraph", "digraph")),
    "strict { a:n }" to listOf(listOf("strict", "strict", "strict { a:n }"), listOf("a", "a", "a")),
    "digraph \"my\" + \" graph\" { \"a\" + \"b\" }" to listOf(listOf("my graph", "\"my\" + \" graph\"", "digraph \"my\" + \" graph\" { \"a\" + \"b\" }"), listOf("ab", "\"a\" + \"b\"", "\"a\" + \"b\"")),
    "graph { /* c */ { a } subgraph { b } }" to listOf(listOf("graph", "graph", "graph { /* c */ { a } subgraph { b } }"), listOf("subgraph", "{", "{ a }"), listOf("a", "a", "a"), listOf("subgraph", "subgraph", "subgraph { b }"), listOf("b", "b", "b")),
    "digraph { subgraph\n cluster_a\n {\n x\n }\n subgraph s; <h> }" to listOf(listOf("digraph", "digraph", "digraph { subgraph\n cluster_a\n {\n x\n }\n subgraph s; <h> }"), listOf("cluster_a", "cluster_a", "subgraph\n cluster_a\n {\n x\n }"), listOf("x", "x", "x"), listOf("s", "s", "subgraph s"), listOf("<h>", "<h>", "<h>")),
    "digraph G { a -> { b } -> subgraph z { d" to listOf(listOf("G", "G", "digraph G { a -> { b } -> subgraph z { d"), listOf("a", "a", "a"), listOf("subgraph", "{", "{ b }"), listOf("b", "b", "b"), listOf("z", "z", "subgraph z { d"), listOf("d", "d", "d")),
)

/** `text to its folds as [first line, last line]` */
private val FOLD_CASES: List<Pair<String, List<List<Int>>>> = listOf(
    "digraph { a -> b }" to emptyList(),
    "digraph {\n  a -> b\n}" to listOf(listOf(0, 2)),
    "digraph\n{\n  a\n}\n" to listOf(listOf(1, 3)),
    "digraph {\n  a [\n    color=red\n  ]\n}" to listOf(listOf(0, 4), listOf(1, 3)),
    "digraph {\n  subgraph s {\n    a\n  }\n  { b }\n}" to listOf(listOf(0, 5), listOf(1, 3)),
    "digraph { /* one line */ }" to emptyList(),
    "/* two\n   lines */\ndigraph { }" to listOf(listOf(0, 1)),
    "digraph {\n  /* a\n     b\n     c */\n}" to listOf(listOf(0, 4), listOf(1, 3)),
    "digraph {\n  // a\n  // b\n}" to listOf(listOf(0, 3)),
    "digraph {\n  a [label=\"two\nlines\"]\n}" to listOf(listOf(0, 3), listOf(1, 2)),
    "digraph {\n  a [label=<\n<b>x</b>\n>]\n}" to listOf(listOf(0, 4), listOf(1, 3)),
    "digraph {\r\n  a\r\n}\r\n" to listOf(listOf(0, 2)),
    "digraph {\n  a [color=red\n  b -> c\n}" to listOf(listOf(0, 3)),
    "digraph {\n  a [color=red\n  b [shape=box\n  ]\n}" to listOf(listOf(0, 4), listOf(2, 3)),
    "digraph {\n  a ]\n  }\n]\n}" to listOf(listOf(0, 2)),
    "digraph {\n  subgraph s {\n  a\n" to emptyList(),
    "digraph {\n  a\n  /* never\n  closed" to listOf(listOf(2, 3)),
    "digraph {\n  a\n}\ndigraph {\n  b\n}" to listOf(listOf(0, 2), listOf(3, 5)),
    "{\n  a\n}" to listOf(listOf(0, 2)),
    "" to emptyList(),
)

/** An outline entry as the fixtures write it. */
fun entryOf(json: JsonObject): OutlineEntry = OutlineEntry(
    kind = OutlineKind.entries.single { it.id == json["kind"].asString },
    name = json["name"].asString,
    start = json["start"].asInt,
    end = json["end"].asInt,
    rangeStart = json["rangeStart"].asInt,
    rangeEnd = json["rangeEnd"].asInt,
    children = json["children"].asJsonArray.map { entryOf(it.asJsonObject) },
)

/** The outline a case of `fixtures/structure` expects. */
fun expectedOutline(expected: JsonObject): List<OutlineEntry> = expected["outline"].asJsonArray.map { entryOf(it.asJsonObject) }

/** The folds a case of `fixtures/structure` expects, as line pairs. */
fun expectedFolds(expected: JsonObject): List<List<Int>> = expected["folds"].asJsonArray.map { pair -> pair.asJsonArray.map { it.asInt } }

/** The outline and fold rules, on the cases of the TypeScript tests and the shared fixtures. No editor and no file. */
class DotOutlineTest : ParsingTestCase("", "gv", DotParserDefinition()) {
    override fun getTestDataPath(): String = SharedFixtures.root.toString()

    private fun outlineOf(text: String): List<OutlineEntry> = parsedOf(text).let { (root, model) -> outline(root, model) }

    private fun lines(entries: List<OutlineEntry>, depth: Int = 0): List<String> = entries.flatMap {
        listOf("${"  ".repeat(depth)}${it.kind.id} ${it.name}@${it.start}") + lines(it.children, depth + 1)
    }

    private fun ranges(text: String, entries: List<OutlineEntry>): List<List<String>> = entries.flatMap {
        listOf(listOf(it.name, text.substring(it.start, it.end), text.substring(it.rangeStart, it.rangeEnd))) + ranges(text, it.children)
    }

    private fun foldLines(text: String): List<List<Int>> = folds(text).map { listOf(it.startLine, it.endLine) }

    // The outline

    fun testEveryTextHasTheOutlineOfTheTypeScriptRule() {
        assertEquals(OUTLINE_CASES.toMap(), OUTLINE_CASES.associate { (text) -> text to lines(outlineOf(text)) })
    }

    fun testEveryEntryHasTheRangeOfItsNameAndOfTheWholeOfIt() {
        assertEquals(RANGE_CASES.toMap(), RANGE_CASES.associate { (text) -> text to ranges(text, outlineOf(text)) })
    }

    fun testClustersAndNodesAreUnderTheGraphEachNodeUnderTheBlockItIsFirstIn() {
        fun node(name: String, start: Int) = OutlineEntry(OutlineKind.NODE, name, start, start + 1, start, start + 1, emptyList())

        val expected = OutlineEntry(
            OutlineKind.GRAPH, "G", 8, 9, 0, 65,
            listOf(
                OutlineEntry(OutlineKind.CLUSTER, "cluster_a", 21, 30, 12, 36, listOf(node("x", 33))),
                OutlineEntry(OutlineKind.CLUSTER, "cluster_b", 46, 55, 37, 61, listOf(node("y", 58))),
                node("z", 62),
            ),
        )

        assertEquals(listOf(expected), outlineOf("digraph G { subgraph cluster_a { x } subgraph cluster_b { y } z }"))
        assertEquals(listOf("graph", "cluster", "subgraph", "node"), OutlineKind.entries.map { it.id })
    }

    fun testANodeWrittenThreeTimesIsListedOnceWhereItIsFirstWritten() {
        assertEquals(
            listOf("graph digraph@0", "  node n@10", "  node a@15", "  subgraph s@27"),
            lines(outlineOf("digraph { n -> a; subgraph s { n } n [shape=box] }")),
        )
    }

    fun testEverySharedCaseHasItsOutlineAndItsFolds() {
        val shared = SharedFixtures.cases("structure")
        assertTrue(shared.size >= 6)

        for (case in shared) {
            val expected = case.expected.asJsonObject
            assertEquals(case.name, expectedOutline(expected), outlineOf(case.text))
            assertEquals(case.name, expectedFolds(expected), foldLines(case.text))
        }
    }

    // The folds

    fun testEveryTextHasTheFoldsOfTheTypeScriptRule() {
        assertEquals(FOLD_CASES.toMap(), FOLD_CASES.associate { (text) -> text to foldLines(text) })
    }

    fun testABlockAListAndABlockCommentOnTheSameLinesFoldApart() {
        assertEquals(listOf(listOf(0, 6), listOf(2, 5), listOf(2, 5), listOf(2, 5)), foldLines("digraph {\n\nsubgraph s { a [ /*\n\n\n*/ ] }\n}"))
        assertEquals(listOf(listOf(0, 2), listOf(0, 1), listOf(1, 2)), foldLines("digraph { a [\n] b [\n] }"))
    }

    fun testABlockOnOneLineDoesNotFold() {
        assertEquals(emptyList<Fold>(), folds("digraph { subgraph s { a [color=red] /* c */ } }"))
    }

    fun testAFoldRunsFromItsOpenerToTheEndOfItsCloserAndKnowsItsKind() {
        val text = "digraph {\n  a [\n    color=red\n  ]\n  /* two\n  lines */\n}"

        assertEquals(
            listOf(
                Fold(FoldKind.BLOCK, 8, text.length, 0, 6),
                Fold(FoldKind.LIST, 14, 33, 1, 3),
                Fold(FoldKind.COMMENT, 36, 53, 4, 5),
            ),
            folds(text),
        )
        assertEquals(listOf("{...}", "[...]", "/*...*/"), FoldKind.entries.map { it.placeholder })
    }
}
