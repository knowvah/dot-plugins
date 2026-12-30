// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.lang.Commenter

/**
 * How the comment actions write a DOT comment. The line prefix has its space, as VS Code's toggle writes it and as
 * this plugin did in 1.0.0; a line commented without the space is uncommented all the same.
 */
class DotCommenter : Commenter {
    override fun getLineCommentPrefix(): String = "// "

    override fun getBlockCommentPrefix(): String = "/*"

    override fun getBlockCommentSuffix(): String = "*/"

    /** DOT has no comments inside comments, so there is nothing to write in place of an inner one. */
    override fun getCommentedBlockCommentPrefix(): String? = null

    override fun getCommentedBlockCommentSuffix(): String? = null
}
