package com.knowvah.dot.navigation

import com.intellij.testFramework.ParsingTestCase
import com.knowvah.dot.lang.DotParserDefinition
import com.knowvah.dot.lang.SharedFixtures
import com.knowvah.dot.lang.SharedFixtures.CARET
import com.knowvah.dot.lang.model.modelOf

// The case tables of `nodes.test.ts` in `packages/language/src`, written out by a script.

/** `source with a <caret> to the node there as "name: start-end, ...", or null` */
internal val OCCURRENCE_CASES: List<Pair<String, String?>> = listOf(
    "digraph { a<caret> -> b; a [shape=box] }" to "a: 10-11, 18-19",
    "digraph { <caret>a -> b }" to "a: 10-11",
    "digraph { alp<caret>ha -> b; alpha }" to "alpha: 10-15, 22-27",
    "digraph { a -> b; <caret>b -> a }" to "b: 15-16, 18-19",
    "digraph { a -> \"a<caret>\"; a [shape=box] }" to "a: 10-11, 15-18, 20-21",
    "digraph { \"a\" + \"b\" -> ab<caret> }" to "ab: 10-19, 23-25",
    "digraph { a<caret>:n -> b:s }" to "a: 10-11",
    "digraph { a:n -> a:p:s; a<caret> }" to "a: 10-11, 17-18, 24-25",
    "digraph { a -> b; subgraph cluster_x { a<caret> } { a } }" to "a: 10-11, 39-40, 45-46",
    "digraph { a -> { b<caret> c } -> b }" to "b: 17-18, 26-27",
    "digraph { A -> a<caret> }" to "a: 15-16",
    "digraph { 1<caret> -> 1.0 -> \"1\" }" to "1: 10-11, 22-25",
    "digraph { \"é😀\"<caret> -> x; \"é😀\" }" to "é😀: 10-15, 22-27",
    "digraph { a [color=red\n b -> a<caret>" to "a: 10-11, 29-30",
    "digraph { a<caret> -> ; a -> }" to "a: 10-11, 17-18",
    "digraph { a:p<caret>ort -> b }" to null,
    "digraph { a:port:n<caret> -> b }" to null,
    "digraph { a:<caret>n }" to null,
    "digraph { no<caret>de [shape=box] }" to null,
    "di<caret>graph { a }" to null,
    "digraph { a [sha<caret>pe=box] }" to null,
    "digraph { a [label=a<caret>] }" to null,
    "digraph { rank<caret>dir=LR; rankdir }" to null,
    "digraph { subgraph a<caret> { a } }" to null,
    "digraph a<caret> { a }" to null,
    "digraph { a -<caret>> b }" to null,
    "digraph { a ;<caret> ; b }" to null,
    "digraph { a // a<caret>\n}" to null,
    "digraph { a } a<caret>" to null,
    "digraph { <a><caret> -> a }" to null,
    "digraph { <<b>a</b<caret>>> -> a }" to null,
    "digraph { <a> -> a<caret>; \"<a>\" }" to "a: 17-18",
    "digraph { <a> -> \"<a><caret>\" }" to "<a>: 17-22",
    "<caret>" to null,
)

/** `source with a <caret>, the new name, the text after the rename or "error: " and why there is none` */
internal val RENAME_CASES: List<Triple<String, String, String>> = listOf(
    Triple("digraph { <caret>a -> \"a\"; a [shape=box] }", "my node", "digraph { \"my node\" -> \"my node\"; \"my node\" [shape=box] }"),
    Triple("digraph { a<caret> -> b; a }", "start", "digraph { start -> b; start }"),
    Triple("digraph { \"a b\"<caret> -> c }", "ab", "digraph { ab -> c }"),
    Triple("digraph { a<caret>:n -> b; b -> a:s }", "x y", "digraph { \"x y\":n -> b; b -> \"x y\":s }"),
    Triple("digraph { a<caret> }", "node", "digraph { \"node\" }"),
    Triple("digraph { a<caret> }", "Graph", "digraph { \"Graph\" }"),
    Triple("digraph { a<caret> }", "42", "digraph { 42 }"),
    Triple("digraph { a<caret> }", "-.5", "digraph { -.5 }"),
    Triple("digraph { a<caret> }", "4x", "digraph { \"4x\" }"),
    Triple("digraph { a<caret> }", "say \"hi\"", "digraph { \"say \\\"hi\\\"\" }"),
    Triple("digraph { a<caret> }", "<b>", "digraph { \"<b>\" }"),
    Triple("digraph { a<caret> }", "é", "digraph { é }"),
    Triple("digraph { a<caret> }", "a\\b", "digraph { \"a\\b\" }"),
    Triple("digraph { a<caret> -> b }", "b", "digraph { b -> b }"),
    Triple("digraph { \"a\" + \"b\"<caret> -> ab }", "c", "digraph { c -> c }"),
    Triple("digraph { a [label=a]; subgraph a { a<caret> } }", "z", "digraph { z [label=a]; subgraph a { z } }"),
    Triple("digraph { a<caret> }", "", "error: empty-name"),
    Triple("digraph { a<caret> }", "a\\", "error: invalid-name"),
    Triple("digraph { a<caret> }", "a\\\"b", "error: invalid-name"),
    Triple("digraph { a<caret> }", "a\\\nb", "error: invalid-name"),
    Triple("digraph { a:p<caret> }", "b", "error: not-a-node"),
    Triple("digraph { <a><caret> }", "b", "error: not-a-node"),
    Triple("digraph { node<caret> [shape=box] }", "", "error: not-a-node"),
)

/** What starts the expected text of a rename case that gives no rename. */
internal const val ERROR_PREFIX = "error: "
internal const val NOT_A_NODE = "${ERROR_PREFIX}not-a-node"

/** A node and its places as the tables write them: `name: start-end, ...`. */
internal fun written(name: String, ranges: List<Pair<Int, Int>>): String =
    "$name: ${ranges.joinToString { (start, end) -> "$start-$end" }}"

/** The rules for the uses of a node, on the cases of the TypeScript tests and the shared fixtures. No editor and no file. */
class DotNodesTest : ParsingTestCase("", "gv", DotParserDefinition()) {
    override fun getTestDataPath(): String = SharedFixtures.root.toString()

    private fun found(source: String): String? {
        val offset = source.indexOf(CARET)
        assertTrue(source, offset >= 0)
        val occurrences = occurrencesAt(modelOf(source.replace(CARET, "")), offset) ?: return null
        return written(occurrences.name, occurrences.ranges.map { it.startOffset to it.endOffset })
    }

    fun testEveryCursorIsOnTheNodeOfTheTypeScriptRule() {
        assertEquals(OCCURRENCE_CASES.toMap(), OCCURRENCE_CASES.associate { (source) -> source to found(source) })
    }

    fun testTheNameOnTheLeftIsTakenWhenTheCursorIsBetweenTwoNamesThatTouch() {
        assertEquals("a: 10-13", found("digraph { \"a\"<caret>\"b\" }"))
        assertNull(found("digraph { <a><caret>b; b }"))
    }

    fun testAnOffsetOutsideTheTextIsOnNoNode() {
        val model = modelOf("digraph { a }")

        assertNull(occurrencesAt(model, -1))
        assertNull(occurrencesAt(model, 99))
    }

    fun testEverySharedCaseHasItsNodeAndItsPlaces() {
        val shared = SharedFixtures.cases("nodes")
        assertTrue(shared.size >= 8)

        for (case in shared) {
            val expected = case.expected.asJsonObject
            val occurrences = occurrencesAt(modelOf(case.text), checkNotNull(case.caret))
            assertEquals(case.name, expected["name"].takeUnless { it.isJsonNull }?.asString, occurrences?.name)
            assertEquals(
                case.name,
                expected["occurrences"].asJsonArray.map { pair -> pair.asJsonArray.map { it.asInt } },
                occurrences?.ranges.orEmpty().map { listOf(it.startOffset, it.endOffset) },
            )
        }
    }

    fun testANameCanBeWrittenWhenItReadsBackAsItself() {
        val fit = listOf("a", "my node", "node", "42", "-.5", "say \"hi\"", "<b>", "a\\b", "é", "")
        val unfit = listOf("a\\", "a\\\"b", "a\\\nb")

        assertEquals(fit, fit.filter(::canBeWritten))
        assertEquals(emptyList<String>(), unfit.filter(::canBeWritten))
    }

    fun testTheValidatorTakesEveryNameThatCanBeWrittenButTheEmptyOne() {
        val validator = DotNamesValidator()
        val names = RENAME_CASES.filter { (_, _, expected) -> expected != NOT_A_NODE }

        assertEquals(
            names.associate { (_, name, expected) -> name to !expected.startsWith(ERROR_PREFIX) },
            names.associate { (_, name) -> name to validator.isIdentifier(name, null) },
        )
    }

    fun testTheSixKeywordsAreKeywordsInAnyLetterCase() {
        val validator = DotNamesValidator()
        val keywords = listOf("strict", "graph", "digraph", "subgraph", "node", "edge", "Graph", "NODE")

        assertEquals(keywords, keywords.filter { validator.isKeyword(it, null) })
        assertEquals(emptyList<String>(), listOf("a", "nodes", "", "no de").filter { validator.isKeyword(it, null) })
    }
}
