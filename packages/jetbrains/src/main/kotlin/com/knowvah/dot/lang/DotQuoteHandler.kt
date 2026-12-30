// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.codeInsight.editorActions.SimpleTokenSetQuoteHandler
import com.intellij.openapi.editor.highlighter.HighlighterIterator

/**
 * True when a quoted string looks like one whose closing quote is yet to be typed: it has none, or it runs over a
 * line break. A DOT string may span lines, so a quote typed above other strings runs to the next quote, lines
 * below; that is not the string the user means to write.
 */
fun looksUnclosed(literal: CharSequence): Boolean = isUnterminated(DotTokenKind.QUOTED_STRING, literal) || '\n' in literal

/** A typed `"` gets its closing quote, and a `"` typed before the closing one types over it. */
class DotQuoteHandler : SimpleTokenSetQuoteHandler(DotTokenTypes.of(DotTokenKind.QUOTED_STRING)) {
    override fun isNonClosedLiteral(iterator: HighlighterIterator, chars: CharSequence): Boolean =
        looksUnclosed(chars.subSequence(iterator.start, iterator.end))
}
