// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.lang.Language

/**
 * The DOT language of Graphviz, as this plugin reads it.
 *
 * The ID is not plain `DOT`: the IDE refuses a second language with an ID that is taken, and another published
 * plugin has that one. Users see the display name.
 */
object DotLanguage : Language("KnowvahDOT") {
    private fun readResolve(): Any = DotLanguage

    override fun getDisplayName(): String = "DOT"

    /** `A` and `a` are two nodes. Only the six keywords are read in any letter case. */
    override fun isCaseSensitive(): Boolean = true
}
