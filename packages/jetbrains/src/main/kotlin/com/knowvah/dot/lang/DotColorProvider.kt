// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.openapi.command.CommandProcessor
import com.intellij.openapi.editor.ElementColorProvider
import com.intellij.openapi.editor.RangeMarker
import com.intellij.openapi.project.Project
import com.intellij.openapi.util.Key
import com.intellij.psi.PsiDocumentManager
import com.intellij.psi.PsiElement
import com.intellij.psi.util.CachedValueProvider
import com.intellij.psi.util.CachedValuesManager
import com.knowvah.dot.lang.model.ColorEntry
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.Rgba
import com.knowvah.dot.lang.model.colorText
import com.knowvah.dot.lang.model.colorsIn
import com.knowvah.dot.lang.model.colorsWithin
import java.awt.Color

private const val QUOTE = '"'

/** What the undo menu calls a picked colour. */
private const val COMMAND_NAME = "Change Color"

/** A colour is written as an identifier or inside a quoted string. */
private val COLOR_LEAVES = setOf(DotTokenKind.IDENTIFIER, DotTokenKind.QUOTED_STRING)

/**
 * Where a picked colour goes. The picker calls with the same piece of the tree each time the colour changes,
 * though the first change already replaced that piece; the marker follows the colour through those changes.
 */
private class ColorPlace(val project: Project, val marker: RangeMarker, val addQuotes: Boolean)

private val PLACE = Key.create<ColorPlace>("com.knowvah.dot.colorPlace")

/** The colours of a DOT file, in the order of the text, kept until the file changes. */
private fun colorsOf(file: DotFile): List<ColorEntry> =
    CachedValuesManager.getCachedValue(file) { CachedValueProvider.Result.create(colorsIn(DotModel.of(file)), file) }

/** The colour of a leaf that holds exactly one. */
private fun singleColor(element: PsiElement): ColorEntry? {
    if (DotTokenTypes.kindOf(element.node?.elementType) !in COLOR_LEAVES) return null
    val file = element.containingFile as? DotFile ?: return null
    val range = element.textRange
    return colorsWithin(colorsOf(file), range.startOffset, range.endOffset).singleOrNull()
}

private fun placeOf(element: PsiElement): ColorPlace? {
    if (!element.isValid) return null
    val entry = singleColor(element) ?: return null
    val manager = PsiDocumentManager.getInstance(element.project)
    val document = manager.getDocument(element.containingFile)?.takeIf(manager::isCommitted) ?: return null
    // `#` needs quotes in DOT, so a colour written without them gets them.
    val addQuotes = DotTokenTypes.kindOf(element.node.elementType) != DotTokenKind.QUOTED_STRING
    return ColorPlace(element.project, document.createRangeMarker(entry.start, entry.end), addQuotes)
}

/**
 * A colour swatch in the gutter for a value that holds one colour, and the platform's picker on it. A list of
 * several colours in one string has no swatch: the platform draws one per piece of the tree.
 */
class DotColorProvider : ElementColorProvider {
    override fun getColorFrom(element: PsiElement): Color? {
        val (red, green, blue, alpha) = singleColor(element)?.rgba ?: return null
        return Color(red, green, blue, alpha)
    }

    /** Writes the colour as `#rrggbb` or `#rrggbbaa` through the document; the changes of one swatch undo as one. */
    override fun setColorTo(element: PsiElement, color: Color) {
        val place = element.getUserData(PLACE) ?: placeOf(element)?.also { element.putUserData(PLACE, it) } ?: return
        val marker = place.marker
        if (!marker.isValid) return
        val text = colorText(Rgba(color.red, color.green, color.blue, color.alpha))
        val written = if (place.addQuotes) "$QUOTE$text$QUOTE" else text
        val change = Runnable { marker.document.replaceString(marker.startOffset, marker.endOffset, written) }
        CommandProcessor.getInstance().executeCommand(place.project, change, COMMAND_NAME, place, marker.document)
    }
}
