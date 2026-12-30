// SPDX-License-Identifier: MIT
/**
 * How a colour is written in DOT, as https://dot-engine.knowvah.com/docs/colors shows it: a name, `#rgb`,
 * `#rrggbb`, `#rrggbbaa`, three numbers for hue, saturation and brightness, or `/scheme/name`. A value can hold
 * several colours with `:` between them, each with a `;weight`. The check for bad colours and the colour swatches
 * both read values through this file, which mirrors `packages/language/src/color-forms.ts`.
 */
package com.knowvah.dot.lang.model

/** [SCHEME] is a colour that names its list (`/svg/red`, `//3`); only that list can say whether it exists. */
enum class ColorForm { NAME, HEX, HSV, SCHEME }

/** One colour of a value, without its weight or the white space around it. Offsets count the value's text. */
data class ColorItem(val text: String, val start: Int, val end: Int)

private const val LIST_SEPARATOR = ':'
private const val WEIGHT_SEPARATOR = ';'
private const val SCHEME_PREFIX = '/'
private const val BLANKS = " \t\r\n"
private const val BLANK = "[ \\t\\r\\n]"

private val HEX = Regex("#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})", RegexOption.IGNORE_CASE)

/** A number without a sign: `1`, `1.`, `0.5`, `.5`, `1e-1`. No digit can be read in two ways. */
private const val NUMBER = "(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:e[+-]?[0-9]+)?"

/** Three numbers, or four with an opacity, with white space or commas between them. */
private val HSV = Regex("$NUMBER(?:(?:$BLANK|,)+$NUMBER){2,3}", RegexOption.IGNORE_CASE)

/** The form of one colour, or null when it is none of them. Letter case is ignored. */
fun colorForm(text: String): ColorForm? = when {
    text.startsWith(SCHEME_PREFIX) -> ColorForm.SCHEME
    HEX.matches(text) -> ColorForm.HEX
    HSV.matches(text) -> ColorForm.HSV
    text.lowercase() in DotTable.shared.x11 -> ColorForm.NAME
    else -> null
}

/** The colour in [value] from [start], where one `:`-separated part begins, to [end]. */
private fun itemIn(value: String, start: Int, end: Int): ColorItem? {
    val part = value.substring(start, end)
    val color = part.substringBefore(WEIGHT_SEPARATOR)
    val leading = color.indexOfFirst { it !in BLANKS }
    if (leading < 0) return null
    val text = color.substring(leading).trimEnd { it in BLANKS }
    return ColorItem(text, start + leading, start + leading + text.length)
}

/** The colours of a value, in order. An empty part (`red:`) gives none. */
fun colorItems(value: String): List<ColorItem> {
    val items = mutableListOf<ColorItem>()
    var start = 0
    while (start <= value.length) {
        val separator = value.indexOf(LIST_SEPARATOR, start)
        val end = if (separator < 0) value.length else separator
        itemIn(value, start, end)?.let(items::add)
        start = end + 1
    }
    return items
}
