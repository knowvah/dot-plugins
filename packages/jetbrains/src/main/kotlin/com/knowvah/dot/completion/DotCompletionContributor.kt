// SPDX-License-Identifier: MIT
package com.knowvah.dot.completion

import com.intellij.codeInsight.completion.CompletionContributor
import com.intellij.codeInsight.completion.CompletionParameters
import com.intellij.codeInsight.completion.CompletionProvider
import com.intellij.codeInsight.completion.CompletionResultSet
import com.intellij.codeInsight.completion.CompletionType
import com.intellij.codeInsight.lookup.LookupElement
import com.intellij.codeInsight.lookup.LookupElementBuilder
import com.intellij.openapi.project.DumbAware
import com.intellij.patterns.PlatformPatterns
import com.intellij.util.ProcessingContext
import com.intellij.util.ui.ColorIcon
import com.knowvah.dot.lang.DotFile
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.DotTable
import java.awt.Color

private const val ICON_SIZE = 16

/** What the list says at the right of an item. */
private val TYPE_TEXTS = mapOf(
    CompletionKind.KEYWORD to "keyword",
    CompletionKind.ATTRIBUTE to "attribute",
    CompletionKind.VALUE to "value",
    CompletionKind.NODE to "node",
    CompletionKind.COMPASS to "compass point",
)

private fun colorIcon(name: String): ColorIcon {
    val (red, green, blue, alpha) = DotTable.shared.x11.getValue(name)
    return ColorIcon(ICON_SIZE, Color(red, green, blue, alpha))
}

/** The items of the list. Each keeps its [DotCompletion] as its object; a colour name shows its colour. */
internal fun lookupElements(completions: List<DotCompletion>): List<LookupElement> {
    val colors = areColors(completions)
    return completions.map { completion ->
        val element = LookupElementBuilder.create(completion, completion.label)
            .withTypeText(TYPE_TEXTS.getValue(completion.kind))
            .withBoldness(completion.kind == CompletionKind.KEYWORD)
        if (colors) element.withIcon(colorIcon(completion.label)) else element
    }
}

/**
 * Completion in a DOT file: what `DotCompletions.kt` says fits at the cursor. The platform puts a dummy word at
 * the cursor of a copy of the file before it asks; the place is read from the file as it is, and the platform
 * filters the items by the word being typed. No index is used, so it also answers while indexes are built.
 */
class DotCompletionContributor : CompletionContributor(), DumbAware {
    init {
        extend(CompletionType.BASIC, PlatformPatterns.psiElement(), DotCompletionProvider)
    }
}

private object DotCompletionProvider : CompletionProvider<CompletionParameters>() {
    override fun addCompletions(parameters: CompletionParameters, context: ProcessingContext, result: CompletionResultSet) {
        val file = parameters.originalFile as? DotFile ?: return
        val found = completionsAt(file.text, parameters.offset) { DotModel.of(file).nodes }
        result.addAllElements(lookupElements(found))
    }
}
