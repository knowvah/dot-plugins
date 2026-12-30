package com.knowvah.dot.lang.model

import com.intellij.testFramework.ParsingTestCase
import com.knowvah.dot.lang.DotParserDefinition
import com.knowvah.dot.lang.SharedFixtures

// The case tables of `packages/language/src/colors.test.ts`, written out by a script.

/** `one colour to its r,g,b,a or null` */
private val COLOR_CASES: List<Pair<String, String?>> = listOf(
    "red" to "255,0,0,255",
    "RED" to "255,0,0,255",
    "crimson" to "220,20,60,255",
    "gray50" to "127,127,127,255",
    "transparent" to "255,255,254,0",
    "purple" to "160,32,240,255",
    "/x11/purple" to "160,32,240,255",
    "/svg/purple" to "128,0,128,255",
    "/SVG/Purple" to "128,0,128,255",
    "#ff0000" to "255,0,0,255",
    "#FF0000" to "255,0,0,255",
    "#ff000080" to "255,0,0,128",
    "#2e8b57" to "46,139,87,255",
    "#f80" to "255,136,0,255",
    "#00000000" to "0,0,0,0",
    "0.0 1.0 1.0" to "255,0,0,255",
    "0 0 1" to "255,255,255,255",
    "0 0 0" to "0,0,0,255",
    "1 1 1" to "255,0,0,255",
    "0.6 0.9 0.8" to "20,93,204,255",
    "0.16,0.5,0.7" to "178,174,89,255",
    ".6, .5, .3" to "38,53,76,255",
    "0.3 0.4 1 0.5" to "173,255,153,127",
    "2 5 9" to "255,0,0,255",
    "/accent3/1" to null,
    "/svg/nope" to null,
    "/purple" to null,
    "//purple" to null,
    "nope" to null,
    "#12345" to null,
    "0.5 0.5" to null,
    "" to null,
)

/** `text to its colours` */
private val IN_TEXT_CASES: List<Pair<String, List<String>>> = listOf(
    "digraph { a [color=red] }" to listOf("red=255,0,0,255"),
    "digraph { a [color=\"red\"] }" to listOf("red=255,0,0,255"),
    "digraph { a [color=\"red:blue;0.5\"] }" to listOf("red=255,0,0,255", "blue=0,0,255,255"),
    "digraph { a [color=\" red ; 0.3 : #00ff00 \"] }" to listOf("red=255,0,0,255", "#00ff00=0,255,0,255"),
    "digraph { a [fillcolor=\"0.0 1.0 1.0:/svg/purple\"] }" to listOf("0.0 1.0 1.0=255,0,0,255", "/svg/purple=128,0,128,255"),
    "digraph { bgcolor=transparent; a [fontcolor=\"#ff000080\"] }" to listOf("transparent=255,255,254,0", "#ff000080=255,0,0,128"),
    "digraph { subgraph cluster_a { pencolor=navy } a -> b [labelfontcolor=gold] }" to listOf("navy=0,0,128,255", "gold=255,215,0,255"),
    "digraph { a [color=\"red:nope:/accent3/1:blue\"] }" to listOf("red=255,0,0,255", "blue=0,0,255,255"),
    "digraph { a [color=\"red" to listOf("red=255,0,0,255"),
    "digraph { a [color=\"red] }" to emptyList(),
    "digraph { a [color=red\n b [color=blue] }" to listOf("red=255,0,0,255", "blue=0,0,255,255"),
    "digraph { a [label=red, shape=red, colorscheme=red, style=\"red\"] }" to emptyList(),
    "digraph { a [colour=red] }" to emptyList(),
    "digraph { a [color=<red>] }" to emptyList(),
    "digraph { a [color=\"\"] [color=] [color] }" to emptyList(),
    "digraph { a [color=\"re\" + \"d\"] }" to emptyList(),
    "digraph { a [color=\"red\" + \"\"] }" to emptyList(),
    "digraph { a [color=\"red\\\n\"] }" to emptyList(),
    "digraph { a [color=\"\\\"red\"] }" to emptyList(),
    "digraph { a [color=red] } digraph { b [color=blue] }" to listOf("red=255,0,0,255"),
    "digraph { a [color=\"é:red\"] }" to listOf("red=255,0,0,255"),
)

private fun channels(rgba: Rgba): String = "${rgba.red},${rgba.green},${rgba.blue},${rgba.alpha}"

/** The colours of a text and the text of a colour, with no editor. */
class DotColorsTest : ParsingTestCase("", "gv", DotParserDefinition()) {
    private val table = DotTable.shared

    override fun getTestDataPath(): String = SharedFixtures.root.toString()

    /** The colours of [text] as `"the text of the range"=r,g,b,a`. */
    private fun found(text: String): List<String> =
        colorsIn(modelOf(text)).map { "${text.substring(it.start, it.end)}=${channels(it.rgba)}" }

    fun testEveryColourIsReadAsTheTypeScriptRuleReadsIt() {
        assertEquals(COLOR_CASES.toMap(), COLOR_CASES.associate { (text) -> text to colorOf(text)?.let(::channels) })
    }

    fun testEveryNameOfTheTwoListsIsRead() {
        for ((name, rgba) in table.x11) assertEquals(name, rgba, colorOf(name.uppercase()))
        for ((name, rgba) in table.svg) assertEquals(name, rgba, colorOf("/svg/$name"))
    }

    fun testEveryTextGivesTheColoursOfTheTypeScriptRule() {
        assertEquals(IN_TEXT_CASES.toMap(), IN_TEXT_CASES.associate { (text) -> text to found(text) })
    }

    fun testEachColourOfAListHasItsOwnRangeWithoutItsWeight() {
        assertEquals(
            listOf(ColorEntry(20, 23, Rgba(255, 0, 0, 255)), ColorEntry(24, 28, Rgba(0, 0, 255, 255))),
            colorsIn(modelOf("digraph { a [color=\"red:blue;0.5\"] }")),
        )
    }

    fun testABareNameIsNotResolvedWhenAColorschemeIsSetAnywhere() {
        val text = "digraph { a [color=red, fillcolor=\"#00ff00:3:/svg/red\"]; node [colorscheme=blues9] }"

        assertEquals(listOf("#00ff00=0,255,0,255", "/svg/red=255,0,0,255"), found(text))
    }

    fun testAColourIsWrittenAsHexWithItsAlphaOnlyWhenItIsNotOpaque() {
        val cases = listOf(
            Rgba(255, 0, 0, 255) to "#ff0000",
            Rgba(255, 0, 0, 128) to "#ff000080",
            Rgba(0, 0, 0, 0) to "#00000000",
            Rgba(1, 2, 3, 255) to "#010203",
            Rgba(171, 205, 239, 254) to "#abcdeffe",
        )

        assertEquals(cases.map { it.second }, cases.map { colorText(it.first) })
        assertEquals(Rgba(18, 52, 86, 120), colorOf(colorText(Rgba(18, 52, 86, 120))))
    }

    fun testEverySharedCaseGivesItsColours() {
        val shared = SharedFixtures.cases("colors")
        assertTrue(shared.size >= 8)

        for (case in shared) {
            val expected = case.expected.asJsonArray.map { it.asJsonObject }.map { entry ->
                val (red, green, blue, alpha) = entry["rgba"].asJsonArray.map { it.asInt }
                ColorEntry(entry["start"].asInt, entry["end"].asInt, Rgba(red, green, blue, alpha))
            }
            assertEquals(case.name, expected, colorsIn(modelOf(case.text)))
        }
    }

    fun testTheColoursInsideARangeAreFoundInASortedList() {
        val entries = colorsIn(modelOf("digraph { a [color=red, fillcolor=\"blue:green\", fontcolor=gold] }"))

        assertEquals(4, entries.size)
        assertEquals(listOf(entries[0]), colorsWithin(entries, entries[0].start, entries[0].end))
        assertEquals(entries.subList(1, 3), colorsWithin(entries, entries[1].start - 1, entries[2].end + 1))
        assertEquals(emptyList<ColorEntry>(), colorsWithin(entries, 0, entries[0].start))
        assertEquals(emptyList<ColorEntry>(), colorsWithin(entries, entries[1].start + 1, entries[1].end))
        assertEquals(emptyList<ColorEntry>(), colorsWithin(emptyList(), 0, 100))
    }
}
