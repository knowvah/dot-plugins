// SPDX-License-Identifier: MIT
package com.knowvah.dot.documentation

import com.intellij.DynamicBundle
import com.intellij.model.Pointer
import com.intellij.platform.backend.documentation.DocumentationResult
import com.intellij.platform.backend.documentation.DocumentationTarget
import com.intellij.platform.backend.documentation.DocumentationTargetProvider
import com.intellij.platform.backend.presentation.TargetPresentation
import com.intellij.psi.PsiFile
import com.knowvah.dot.lang.DotFile
import com.knowvah.dot.lang.model.AttributeInfo
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.docsUrl
import com.knowvah.dot.lang.model.hoverAt
import com.knowvah.dot.lang.model.hoverHtml

/** The language the IDE is shown in, as a tag: `en`, `es`, `zh-CN`. */
fun ideLanguage(): String = DynamicBundle.getLocale().toLanguageTag()

/**
 * The documentation of one attribute. It holds the entry of the table and no piece of the file, so it stays
 * good while the file changes. [language] decides the language of the link.
 */
class DotDocumentationTarget(val facts: AttributeInfo, private val language: String) : DocumentationTarget {
    /** The text of the popup. */
    val html: String get() = hoverHtml(facts, language)

    override fun createPointer(): Pointer<out DocumentationTarget> = Pointer.hardPointer(this)

    override fun computePresentation(): TargetPresentation = TargetPresentation.builder(facts.name).presentation()

    override fun computeDocumentation(): DocumentationResult =
        DocumentationResult.documentation(html).externalUrl(docsUrl(facts.url, language))
}

/**
 * Quick documentation in a DOT file, on hover and through View > Quick Documentation: the facts of the attribute
 * whose name is at the offset. On anything else it offers nothing.
 */
class DotDocumentationProvider : DocumentationTargetProvider {
    override fun documentationTargets(file: PsiFile, offset: Int): List<DocumentationTarget> {
        if (file !is DotFile) return emptyList()
        val hover = hoverAt(DotModel.of(file), offset) ?: return emptyList()
        return listOf(DotDocumentationTarget(hover.facts, ideLanguage()))
    }
}
