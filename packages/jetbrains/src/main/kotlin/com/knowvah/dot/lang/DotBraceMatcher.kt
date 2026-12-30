// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.lang.BracePair
import com.intellij.lang.PairedBraceMatcher
import com.intellij.psi.PsiFile
import com.intellij.psi.tree.IElementType

/**
 * The pairs the editor matches, highlights and closes as they are typed: braces and brackets. Braces are
 * structural: a pair of them matches even with a list between them that was never closed.
 */
class DotBraceMatcher : PairedBraceMatcher {
    private val pairs = arrayOf(
        BracePair(DotTokenTypes.of(DotTokenKind.LEFT_BRACE), DotTokenTypes.of(DotTokenKind.RIGHT_BRACE), true),
        BracePair(DotTokenTypes.of(DotTokenKind.LEFT_BRACKET), DotTokenTypes.of(DotTokenKind.RIGHT_BRACKET), false),
    )

    override fun getPairs(): Array<BracePair> = pairs

    /** A closing bracket is added wherever the opening one is typed. */
    override fun isPairedBracesAllowedBeforeType(lbraceType: IElementType, contextType: IElementType?): Boolean = true

    override fun getCodeConstructStart(file: PsiFile?, openingBraceOffset: Int): Int = openingBraceOffset
}
