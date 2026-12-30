// SPDX-License-Identifier: MIT
package com.knowvah.dot.navigation

import com.intellij.openapi.util.TextRange
import com.intellij.psi.AbstractElementManipulator
import com.knowvah.dot.psi.DotNodeId

/**
 * How a reference to a node is rewritten when the node is renamed: the new name goes over the whole id, with
 * quotes when it needs them, whatever part of the id the reference covers.
 */
class DotIdManipulator : AbstractElementManipulator<DotNodeId>() {
    override fun handleContentChange(element: DotNodeId, range: TextRange, newContent: String): DotNodeId {
        element.setName(newContent)
        return element
    }

    override fun getRangeInElement(element: DotNodeId): TextRange = element.nameIdentifier.textRangeInParent
}
