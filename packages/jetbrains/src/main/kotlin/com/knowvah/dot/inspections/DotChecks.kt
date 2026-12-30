// SPDX-License-Identifier: MIT
/**
 * The four checks of an attribute, as plain functions from the model of a file to findings: no tree, no editor.
 * They mirror `packages/language/src/diagnostics.ts` rule for rule, and the shared diagnostics cases hold the
 * two together. An attribute the table does not know is reported by the first check and by no other.
 */
package com.knowvah.dot.inspections

import com.knowvah.dot.lang.model.AttributeInfo
import com.knowvah.dot.lang.model.AttributeSite
import com.knowvah.dot.lang.model.DotMessages
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.DotPlace
import com.knowvah.dot.lang.model.DotTable
import com.knowvah.dot.lang.model.colorForm
import com.knowvah.dot.lang.model.colorItems
import com.knowvah.dot.lang.model.fitsPlace

private const val SHAPE_ATTRIBUTE = "shape"
private const val COLORSCHEME_ATTRIBUTE = "colorscheme"
private val COLOR_TYPES = setOf("color", "colorList")
private const val TRUE_VALUE = "true"
private const val FALSE_VALUE = "false"

/** What Graphviz reads as a boolean besides `true` and `false`. */
private val BOOLEAN_WORDS = setOf("yes", "no")
private val INTEGER = Regex("[+-]?[0-9]+")
private const val LIST_JOINER = ", "

/** `{1}` of the message for a misplaced attribute. */
private val PLACE_WORDS = mapOf(
    DotPlace.GRAPH to "a graph",
    DotPlace.CLUSTER to "a cluster",
    DotPlace.SUBGRAPH to "a subgraph",
    DotPlace.NODE to "a node",
    DotPlace.EDGE to "an edge",
)

private val table: DotTable get() = DotTable.shared

/** The closed list of an attribute's values in lower case, or null when anything goes. */
private fun closedList(info: AttributeInfo): Set<String>? {
    val list = if (info.name == SHAPE_ATTRIBUTE) table.shapes else info.values
    return list?.map { it.lowercase() }?.toSet()
}

private val CLOSED_LISTS: Map<String, Set<String>?> by lazy { table.attributes.associate { it.name to closedList(it) } }

private fun onName(site: AttributeSite, message: String, fix: DotTextFix? = null) = DotFinding(site.nameStart, site.nameEnd, message, fix)

/** A finding on a value that is there. */
private fun onValue(site: AttributeSite, message: String) = DotFinding(checkNotNull(site.valueStart), checkNotNull(site.valueEnd), message)

/** The sites of attributes the table knows, each with its entry. */
private fun known(model: DotModel): List<Pair<AttributeSite, AttributeInfo>> =
    model.sites.mapNotNull { site -> table.attribute(site.name)?.let { site to it } }

/** The value of a site when it is checked: an empty value, an HTML-like value and a missing value never are. */
private fun checkedValue(site: AttributeSite): String? = site.value?.takeIf { it.isNotEmpty() }

/** Attributes the table does not know, each with the nearest known name as its fix when one is near. */
fun unknownAttributeFindings(model: DotModel): List<DotFinding> {
    val names = table.attributes.map { it.name }
    val suggestions = mutableMapOf<String, String?>()
    return model.sites.filter { table.attribute(it.name) == null }.map { site ->
        val suggestion = suggestions.getOrPut(site.name) { nearest(site.name, names) }
        onName(site, DotMessages.message("unknown-attribute", site.name), suggestion?.let(::replacement))
    }
}

/** Attributes written where they do not apply: `shape` on an edge, `rankdir` in a cluster. */
fun misplacedAttributeFindings(model: DotModel): List<DotFinding> =
    known(model).filter { (site, info) -> !fitsPlace(site.place, info.appliesTo) }.map { (site, info) ->
        val applies = info.appliesTo.joinToString(LIST_JOINER) { it.id }
        onName(site, DotMessages.message("misplaced-attribute", site.name, PLACE_WORDS.getValue(site.place), applies))
    }

/** A list with `true` and `false` is read by Graphviz's boolean rule, which also takes these. */
private fun isBooleanSpelling(list: Set<String>, value: String): Boolean {
    if (TRUE_VALUE !in list || FALSE_VALUE !in list) return false
    return value in BOOLEAN_WORDS || INTEGER.matches(value)
}

private fun invalidValue(site: AttributeSite, value: String): DotFinding? {
    val list = CLOSED_LISTS[site.name] ?: return null
    val lower = value.lowercase()
    if (lower in list || isBooleanSpelling(list, lower)) return null
    return onValue(site, DotMessages.message("invalid-value", value, site.name))
}

/** Values that are not in the closed list of their attribute, letter case ignored. Colours are not checked here. */
fun invalidValueFindings(model: DotModel): List<DotFinding> = known(model).mapNotNull { (site, info) ->
    val value = checkedValue(site)
    if (value == null || info.type in COLOR_TYPES) null else invalidValue(site, value)
}

/** One finding for a value, naming the first of its colours that is none. */
private fun invalidColor(site: AttributeSite, value: String): DotFinding? {
    val bad = colorItems(value).firstOrNull { colorForm(it.text) == null } ?: return null
    return onValue(site, DotMessages.message("invalid-color", bad.text))
}

/**
 * Values of a colour attribute that hold a text which is no colour. With a `colorscheme` anywhere in the file,
 * a colour may be a name of that scheme, which the table does not hold: then nothing is checked.
 */
fun invalidColorFindings(model: DotModel): List<DotFinding> {
    if (model.sites.any { it.name == COLORSCHEME_ATTRIBUTE }) return emptyList()
    return known(model).mapNotNull { (site, info) ->
        val value = checkedValue(site)
        if (value == null || info.type !in COLOR_TYPES) null else invalidColor(site, value)
    }
}
