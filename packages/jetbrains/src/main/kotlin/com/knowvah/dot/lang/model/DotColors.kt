// SPDX-License-Identifier: MIT
/**
 * The colours written in a DOT text, each with its range and its red, green, blue and opacity, for the swatches
 * the IDE draws; and the text a colour picker writes back. Plain functions, the same as
 * `packages/language/src/colors.ts`.
 */
package com.knowvah.dot.lang.model

/** One colour of a text. The range is the colour alone: without quotes, its weight, or the other colours of a list. */
data class ColorEntry(val start: Int, val end: Int, val rgba: Rgba)

private val COLOR_TYPES = setOf("color", "colorList")
private const val COLORSCHEME_ATTRIBUTE = "colorscheme"
private const val QUOTE = '"'
private const val OPAQUE = 255
private const val HEX_RADIX = 16
private const val SHORT_HEX_DIGITS = 3
private const val HUE_SECTORS = 6
private val NUMBER_SEPARATOR = Regex("[ \\t\\r\\n,]+")

private val table: DotTable get() = DotTable.shared

/** The lists a colour can name in front: `/svg/red`, `/x11/red`. Any other scheme is not resolved. */
private val SCHEMES: List<Pair<String, Map<String, Rgba>>> by lazy { listOf("/svg/" to table.svg, "/x11/" to table.x11) }

private fun schemeColor(text: String): Rgba? {
    val lower = text.lowercase()
    val (prefix, colors) = SCHEMES.firstOrNull { lower.startsWith(it.first) } ?: return null
    return colors[lower.substring(prefix.length)]
}

/** `#rgb`, `#rrggbb` or `#rrggbbaa`; each digit of the short form counts twice. */
private fun hexColor(text: String): Rgba {
    val written = text.substring(1)
    val digits = if (written.length == SHORT_HEX_DIGITS) written.map { "$it$it" }.joinToString("") else written
    val channels = digits.chunked(2).map { it.toInt(HEX_RADIX) }
    return Rgba(channels[0], channels[1], channels[2], channels.getOrElse(3) { OPAQUE })
}

private fun clamp(value: Double): Double = value.coerceIn(0.0, 1.0)

/** Graphviz stores a channel as a byte by cutting off the fraction, not by rounding. */
private fun toByte(value: Double): Int = (value * OPAQUE).toInt()

/** For each sixth of the colour wheel, which of `[v, p, q, t]` is red, green and blue. */
private val SECTOR_CHANNELS = listOf(
    listOf(0, 3, 1),
    listOf(2, 0, 1),
    listOf(1, 0, 3),
    listOf(1, 2, 0),
    listOf(3, 1, 0),
    listOf(0, 1, 2),
)

/** Hue, saturation and brightness, each 0 to 1, as red, green and blue, each 0 to 1. */
private fun hsvToRgb(hue: Double, saturation: Double, value: Double): List<Double> {
    if (saturation <= 0) return listOf(value, value, value)
    val scaled = (if (hue >= 1) 0.0 else hue) * HUE_SECTORS
    val sector = scaled.toInt()
    val fraction = scaled - sector
    val levels = listOf(
        value,
        value * (1 - saturation),
        value * (1 - saturation * fraction),
        value * (1 - saturation * (1 - fraction)),
    )
    return SECTOR_CHANNELS[sector].map { levels[it] }
}

/** Three numbers, or four with an opacity; a number outside 0 to 1 counts as the nearer end. */
private fun hsvColor(text: String): Rgba {
    val numbers = text.split(NUMBER_SEPARATOR).map { clamp(it.toDouble()) }
    val (red, green, blue) = hsvToRgb(numbers[0], numbers[1], numbers[2]).map(::toByte)
    return Rgba(red, green, blue, toByte(numbers.getOrElse(3) { 1.0 }))
}

/**
 * The colour that [text] stands for, or null: for what is no colour, and for a colour of a scheme the table does
 * not hold (`/accent3/1`). [text] is one colour, as `colorItems` gives it.
 */
fun colorOf(text: String): Rgba? = when (colorForm(text)) {
    ColorForm.HEX -> hexColor(text)
    ColorForm.HSV -> hsvColor(text)
    ColorForm.SCHEME -> schemeColor(text)
    ColorForm.NAME -> table.x11[text.lowercase()]
    null -> null
}

/**
 * How far the text of a value is from the start of its source: 0 without quotes, 1 inside one pair of quotes.
 * Null when the two do not run in step, as with an escape or strings joined by `+`: such a value gets no swatches.
 */
private fun shiftOf(text: String, start: Int, end: Int, value: String): Int? {
    val shift = if (text.getOrNull(start) == QUOTE) 1 else 0
    val inStep = text.startsWith(value, start + shift) && (end - start) - value.length <= shift * 2
    return if (inStep) shift else null
}

private class ColorFinder(private val model: DotModel) {
    /** With a `colorscheme` anywhere, a bare name may belong to that scheme, so it is not resolved. */
    private val bareNames = model.sites.none { it.name == COLORSCHEME_ATTRIBUTE }

    fun of(site: AttributeSite): List<ColorEntry> {
        val value = site.value ?: return emptyList()
        if (table.attribute(site.name)?.type !in COLOR_TYPES) return emptyList()
        // A value that is there has its range.
        val start = checkNotNull(site.valueStart)
        val shift = shiftOf(model.text, start, checkNotNull(site.valueEnd), value) ?: return emptyList()
        return colorItems(value).mapNotNull { entry(it, start + shift) }
    }

    private fun entry(item: ColorItem, offset: Int): ColorEntry? {
        if (!bareNames && colorForm(item.text) == ColorForm.NAME) return null
        return colorOf(item.text)?.let { ColorEntry(offset + item.start, offset + item.end, it) }
    }
}

/** Every colour of the attributes of type `color` and `colorList`, in the order of the text. */
fun colorsIn(model: DotModel): List<ColorEntry> {
    val finder = ColorFinder(model)
    return model.sites.flatMap(finder::of)
}

/** The entries of [entries], which is in the order of the text, that lie from [start] to [end]. */
fun colorsWithin(entries: List<ColorEntry>, start: Int, end: Int): List<ColorEntry> {
    val first = entries.binarySearchBy(start) { it.start }.let { if (it < 0) -it - 1 else it }
    return entries.subList(first, entries.size).takeWhile { it.end <= end }
}

/** A colour as DOT text: `#rrggbb`, or `#rrggbbaa` when it is not fully opaque, in lower case. */
fun colorText(rgba: Rgba): String {
    val channels = listOf(rgba.red, rgba.green, rgba.blue) + if (rgba.alpha == OPAQUE) emptyList() else listOf(rgba.alpha)
    return channels.joinToString("", prefix = "#") { it.toString(HEX_RADIX).padStart(2, '0') }
}
