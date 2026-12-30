package com.knowvah.dot.lang.model

import com.google.gson.JsonArray
import com.google.gson.JsonElement
import com.google.gson.JsonNull
import com.google.gson.JsonObject
import com.intellij.testFramework.ParsingTestCase
import com.knowvah.dot.lang.DotParserDefinition
import com.knowvah.dot.lang.SharedFixtures
import com.knowvah.dot.lang.SharedFixtures.CARET

// The case tables of `packages/language/src/hover.test.ts`, written out by a script.

/** `source to the attribute and the range of its name, or null` */
private val HOVER_CASES: List<Pair<String, String?>> = listOf(
    "digraph { rank<caret>dir=LR }" to "rankdir 10-17",
    "digraph { <caret>rankdir=LR }" to "rankdir 10-17",
    "digraph { rankdir<caret>=LR }" to "rankdir 10-17",
    "digraph { rankdir <caret>= LR }" to null,
    "digraph { rankdir=<caret>LR }" to null,
    "digraph { rankdir=L<caret>R }" to null,
    "digraph { a [sha<caret>pe=box] }" to "shape 13-18",
    "digraph { a [\"sha<caret>pe\"=box] }" to "shape 13-20",
    "digraph { a -> b [color=red, arrow<caret>head=dot] }" to "arrowhead 29-38",
    "digraph { node [font<caret>name=Arial] }" to "fontname 16-24",
    "digraph { subgraph cluster_a { la<caret>bel=x } }" to "label 31-36",
    "digraph { a [rank<caret>dir=LR] }" to "rankdir 13-20",
    "digraph { a [sha<caret>pe] }" to "shape 13-18",
    "digraph { a [sha<caret>pe=] }" to "shape 13-18",
    "digraph { a [color=red\n b [sha<caret>pe=box] }" to "shape 27-32",
    "digraph { a [col<caret>our=red] }" to null,
    "digraph { a [Sha<caret>pe=box] }" to null,
    "digraph { a<caret> [shape=box] }" to null,
    "digraph { sha<caret>pe -> b }" to null,
    "digraph { no<caret>de [shape=box] }" to null,
    "digraph { a [shape=sha<caret>pe] }" to null,
    "digraph { a // sha<caret>pe=box\n}" to null,
    "digraph { } rank<caret>dir=LR" to null,
    "<caret>" to null,
)

/** `(language, locales, the link)`: the cases the contracts list. */
private val DOCS_CASES: List<Triple<String, List<String>, String>> = listOf(
    Triple("es", listOf("es"), "https://dot-engine.knowvah.com/es/docs/direction#rankdir"),
    Triple("es-MX", listOf("es"), "https://dot-engine.knowvah.com/es/docs/direction#rankdir"),
    Triple("es_MX", listOf("es"), "https://dot-engine.knowvah.com/es/docs/direction#rankdir"),
    Triple("ES", listOf("es"), "https://dot-engine.knowvah.com/es/docs/direction#rankdir"),
    Triple("es-419", listOf("de", "es", "fr"), "https://dot-engine.knowvah.com/es/docs/direction#rankdir"),
    Triple("pt-BR", listOf("pt-br"), "https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir"),
    Triple("pt_BR", listOf("pt-br"), "https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir"),
    Triple("pt-br", listOf("pt-BR"), "https://dot-engine.knowvah.com/pt-BR/docs/direction#rankdir"),
    Triple("pt-BR", listOf("pt", "pt-br"), "https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir"),
    Triple("pt-PT", listOf("pt", "pt-br"), "https://dot-engine.knowvah.com/pt/docs/direction#rankdir"),
    Triple("pt", listOf("pt-br"), "https://dot-engine.knowvah.com/docs/direction#rankdir"),
    Triple("de", listOf("es"), "https://dot-engine.knowvah.com/docs/direction#rankdir"),
    Triple("en", listOf("es"), "https://dot-engine.knowvah.com/docs/direction#rankdir"),
    Triple("en-US", listOf("es", "pt-br"), "https://dot-engine.knowvah.com/docs/direction#rankdir"),
    Triple("es", emptyList(), "https://dot-engine.knowvah.com/docs/direction#rankdir"),
    Triple("", listOf("es"), "https://dot-engine.knowvah.com/docs/direction#rankdir"),
)

private const val URL = "https://dot-engine.knowvah.com/docs/direction#rankdir"
private const val ALL_ENGINES = "all"

private fun texts(values: List<String>): JsonArray = JsonArray().also { array -> values.forEach(array::add) }

private fun text(value: String?): JsonElement = if (value == null) JsonNull.INSTANCE else com.google.gson.JsonPrimitive(value)

/** The nine facts as the fixtures write them. */
fun factsJson(facts: AttributeInfo): JsonObject = JsonObject().apply {
    addProperty("name", facts.name)
    add("appliesTo", texts(facts.appliesTo.map { it.id }))
    add("values", facts.values?.let(::texts) ?: JsonNull.INSTANCE)
    add("type", text(facts.type))
    add("default", text(facts.default))
    add("engines", facts.engines?.let(::texts) ?: text(ALL_ENGINES))
    addProperty("status", facts.status)
    add("note", text(facts.note))
    addProperty("url", facts.url)
}

/** The hover rule, the link rule and the text of the popup, with no editor. */
class DotHoverTest : ParsingTestCase("", "gv", DotParserDefinition()) {
    private val table = DotTable.shared

    override fun getTestDataPath(): String = SharedFixtures.root.toString()

    private fun at(source: String): DotHover? {
        val offset = source.indexOf(CARET)
        assertTrue(source, offset >= 0)
        return hoverAt(modelOf(source.replace(CARET, "")), offset)
    }

    private fun info(name: String): AttributeInfo = checkNotNull(table.attribute(name))

    fun testEveryCaseGivesTheAttributeAndTheRangeOfTheTypeScriptRule() {
        val found = HOVER_CASES.associate { (source) -> source to at(source)?.let { "${it.facts.name} ${it.start}-${it.end}" } }

        assertEquals(HOVER_CASES.toMap(), found)
    }

    fun testEverySharedCaseGivesItsNineFactsOrNothing() {
        val shared = SharedFixtures.cases("hover")
        assertTrue(shared.size >= 5)

        for (case in shared) {
            val facts = hoverAt(modelOf(case.text), checkNotNull(case.caret) { case.name })?.facts
            assertEquals(case.name, case.expected, facts?.let(::factsJson) ?: JsonNull.INSTANCE)
        }
        assertTrue(shared.any { it.expected.isJsonNull } && shared.any { it.expected.isJsonObject })
    }

    fun testEveryAttributeIsFoundUnderItsQuotedNameWithTheEntryOfTheTable() {
        for (entry in table.attributes) assertSame(entry.name, entry, at("digraph { \"${entry.name}<caret>\"=x }")?.facts)
    }

    fun testAnOffsetOutsideTheTextGivesNothing() {
        val model = modelOf("digraph { rankdir=LR }")

        assertNull(hoverAt(model, -1))
        assertNull(hoverAt(model, 99))
    }

    // The link

    fun testEveryLanguageCaseGivesTheLinkOfTheTypeScriptRule() {
        assertEquals(DOCS_CASES.map { it.third }, DOCS_CASES.map { (language, locales) -> docsUrl(URL, language, locales) })
    }

    fun testTheLocalesOfTheTableAreUsedWhenNoneAreGiven() {
        assertEquals(URL, docsUrl(URL, "en"))
        assertEquals("https://dot-engine.knowvah.com/es/docs/direction#rankdir", docsUrl(URL, "es-MX"))
        assertEquals("https://dot-engine.knowvah.com/zh-cn/docs/direction#rankdir", docsUrl(URL, "zh-CN"))
        assertEquals("https://dot-engine.knowvah.com/pt-br/docs/direction#rankdir", docsUrl(URL, "pt_BR"))
        assertEquals(URL, docsUrl(URL, "el"))
    }

    fun testOnlyTheFirstDocsFolderOfALinkGetsTheLocale() {
        assertEquals("https://example.com/attrs#rankdir", docsUrl("https://example.com/attrs#rankdir", "es", listOf("es")))
        assertEquals("https://example.com/es/docs/a/docs/b", docsUrl("https://example.com/docs/a/docs/b", "es", listOf("es")))
    }

    // The text of the popup

    fun testThePopupOfRankdirShowsItsFactsInTheOrderOfTheContract() {
        assertEquals(
            "<div class='definition'><pre><code>rankdir</code></pre></div>" +
                "<table class='sections'>" +
                "<tr><td valign='top' class='section'><p>Applies to:</td><td valign='top'>graph</td>" +
                "<tr><td valign='top' class='section'><p>Values:</td><td valign='top'>TB, LR, BT, RL</td>" +
                "<tr><td valign='top' class='section'><p>Default:</td><td valign='top'>TB</td>" +
                "<tr><td valign='top' class='section'><p>Engines:</td><td valign='top'>dot</td>" +
                "</table>" +
                "<div class='content'><p><a href=\"$URL\">Documentation</a></p></div>",
            hoverHtml(info("rankdir"), "en"),
        )
    }

    fun testTheTypeStandsInForAMissingListAndAllEnginesAreWrittenAll() {
        val html = hoverHtml(info("fontname"), "en")

        assertTrue(html, html.contains("<p>Type:</td><td valign='top'>string</td>"))
        assertFalse(html, html.contains("Values:"))
        assertTrue(html, html.contains("<p>Engines:</td><td valign='top'>all</td>"))
        assertTrue(html, html.contains("<p>Applies to:</td><td valign='top'>graph, cluster, node, edge</td>"))
    }

    fun testAFactTheTableLacksHasNoLine() {
        val facts = info("rankdir").copy(default = null, values = null, type = null)

        val html = hoverHtml(facts, "en")

        assertFalse(html, html.contains("Default:") || html.contains("Type:") || html.contains("Values:"))
    }

    fun testTheNoteIsAParagraphWithTheStatusInFrontWhenItIsNotWorks() {
        val works = info("rankdir").copy(note = "A note.")
        val ignored = works.copy(status = "ignored")

        assertTrue(hoverHtml(works, "en").contains("<div class='content'><p>A note.</p><p><a "))
        assertTrue(hoverHtml(ignored, "en").contains("<div class='content'><p><b>Ignored:</b> A note.</p><p><a "))
        assertTrue(hoverHtml(ignored.copy(note = null), "en").contains("<div class='content'><p><b>Ignored.</b></p><p><a "))
    }

    fun testTheFactsAreEscapedSoThatHtmlDoesNotReadThem() {
        val facts = info("rankdir").copy(values = listOf("a<b", "c&d"), default = "<none>", note = "See <x> & \"y\"")

        val html = hoverHtml(facts, "en")

        assertTrue(html, html.contains("a&lt;b, c&amp;d"))
        assertTrue(html, html.contains("<td valign='top'>&lt;none&gt;</td>"))
        assertTrue(html, html.contains("<p>See &lt;x&gt; &amp; &quot;y&quot;</p>"))
    }

    fun testTheLinkFollowsTheLanguageWhenTheDocsHaveIt() {
        val spanish = "<a href=\"https://dot-engine.knowvah.com/es/docs/direction#rankdir\">Documentation</a>"

        assertTrue(hoverHtml(info("rankdir"), "es-MX", listOf("es")).contains(spanish))
        assertTrue(hoverHtml(info("rankdir"), "es").contains(spanish))
        assertTrue(hoverHtml(info("rankdir"), "de", listOf("es")).contains("<a href=\"$URL\">"))
    }

    fun testEveryAttributeOfTheTableHasAPopup() {
        for (entry in table.attributes) {
            val html = hoverHtml(entry, "en")
            assertTrue(entry.name, html.startsWith("<div class='definition'><pre><code>") && html.endsWith("\">Documentation</a></p></div>"))
        }
    }
}
