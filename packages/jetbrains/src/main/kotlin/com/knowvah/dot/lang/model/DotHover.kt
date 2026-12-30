// SPDX-License-Identifier: MIT
/**
 * What the IDE shows for the name of an attribute: the facts of the table, and the link to dot-engine's
 * documentation in the IDE's language. Plain functions; the first two are those of
 * `packages/language/src/hover.ts`, and the text is laid out as the VS Code extension lays out its hover.
 */
package com.knowvah.dot.lang.model

import com.intellij.lang.documentation.DocumentationMarkup
import com.intellij.openapi.util.text.StringUtil

/** The attribute at a cursor. The range is the name as written, with its quotes when it has them. */
data class DotHover(val start: Int, val end: Int, val facts: AttributeInfo)

/**
 * The entry of the attribute whose name is at [offset], or null: for an attribute the table does not know, and
 * anywhere else. A cursor right before or right after the name is on it.
 */
fun hoverAt(model: DotModel, offset: Int): DotHover? {
    val site = model.sites.firstOrNull { offset in it.nameStart..it.nameEnd } ?: return null
    val info = DotTable.shared.attribute(site.name) ?: return null
    return DotHover(site.nameStart, site.nameEnd, info)
}

private const val DOCS_PATH = "/docs/"
private const val SUBTAG_SEPARATOR = '-'

/** The entry of [locales] for a language tag, letter case ignored: the whole tag, else its language alone. */
private fun localeFor(language: String, locales: List<String>): String? {
    val tag = language.lowercase().replace('_', SUBTAG_SEPARATOR)
    val primary = tag.substringBefore(SUBTAG_SEPARATOR)
    fun find(wanted: String): String? = locales.firstOrNull { it.lowercase() == wanted }
    return find(tag) ?: find(primary)
}

/**
 * The documentation link for an IDE whose language is [language] (`es`, `es-MX`, `pt_BR`): [url] with the locale
 * in front of `/docs/` when dot-engine's documentation has that language, else [url], the English page.
 * [locales] are the languages the documentation has besides English.
 */
fun docsUrl(url: String, language: String, locales: List<String> = DotTable.shared.docsLocales): String {
    val locale = localeFor(language, locales) ?: return url
    return url.replaceFirst(DOCS_PATH, "/$locale$DOCS_PATH")
}

private const val WORKS = "works"
private const val LIST_SEPARATOR = ", "
private const val ALL_ENGINES = "all"

private fun escaped(text: String): String = StringUtil.escapeXmlEntities(text)

/** The lines "Applies to", "Values" or "Type", "Default" and "Engines"; a fact the table lacks has no line. */
private fun factLines(facts: AttributeInfo): List<Pair<String, String>> {
    val valuesOrType = facts.values?.let { "Values" to it.joinToString(LIST_SEPARATOR) } ?: ("Type" to facts.type)
    val lines = listOf(
        "Applies to" to facts.appliesTo.joinToString(LIST_SEPARATOR) { it.id },
        valuesOrType,
        "Default" to facts.default,
        "Engines" to (facts.engines?.joinToString(LIST_SEPARATOR) ?: ALL_ENGINES),
    )
    return lines.mapNotNull { (label, value) -> value?.let { label to it } }
}

/** The note, after the status when dot-engine does not fully support the attribute. Null when there is neither. */
private fun noteParagraph(facts: AttributeInfo): String? {
    val status = facts.status.replaceFirstChar { it.uppercase() }
    val note = facts.note?.let(::escaped)
    if (facts.status == WORKS) return note
    return if (note == null) "<b>$status.</b>" else "<b>$status:</b> $note"
}

/**
 * The text of the documentation popup, in the markup the IDE lays out: the name, the facts as a table of lines,
 * the note, and the link "Documentation" in [language] when it is one of [locales]. Facts are escaped.
 */
fun hoverHtml(facts: AttributeInfo, language: String, locales: List<String> = DotTable.shared.docsLocales): String = buildString {
    append(DocumentationMarkup.DEFINITION_START).append("<code>").append(escaped(facts.name)).append("</code>")
    append(DocumentationMarkup.DEFINITION_END)
    append(DocumentationMarkup.SECTIONS_START)
    for ((label, value) in factLines(facts)) {
        append(DocumentationMarkup.SECTION_HEADER_START).append(label).append(':')
        append(DocumentationMarkup.SECTION_SEPARATOR).append(escaped(value)).append(DocumentationMarkup.SECTION_END)
    }
    append(DocumentationMarkup.SECTIONS_END)
    append(DocumentationMarkup.CONTENT_START)
    noteParagraph(facts)?.let { append("<p>").append(it).append("</p>") }
    append("<p><a href=\"").append(escaped(docsUrl(facts.url, language, locales))).append("\">Documentation</a></p>")
    append(DocumentationMarkup.CONTENT_END)
}
