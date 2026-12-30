// SPDX-License-Identifier: MIT
package com.knowvah.dot.navigation

import com.intellij.openapi.project.Project
import com.intellij.psi.PsiFileFactory
import com.intellij.psi.util.PsiTreeUtil
import com.intellij.util.IncorrectOperationException
import com.knowvah.dot.lang.DotFileType
import com.knowvah.dot.lang.model.DotIds
import com.knowvah.dot.psi.DotId
import com.knowvah.dot.psi.DotNodeId

/** Makes pieces of a DOT tree from text: a file is parsed, and the piece is taken from it. */
object DotElementFactory {
    private const val FILE_NAME = "name.dot"

    /**
     * The id that writes [name], with quotes when it needs them. Fails for the empty name and for a name that
     * cannot be written in DOT; the names validator refuses both before a rename gets here.
     */
    fun id(project: Project, name: String): DotId {
        if (name.isEmpty() || !canBeWritten(name)) throw IncorrectOperationException("Not a name a DOT node can have: \"$name\"")
        val file = PsiFileFactory.getInstance(project).createFileFromText(FILE_NAME, DotFileType, "graph { ${DotIds.quoteIfNeeded(name)} }")
        // A name that can be written parses as the one node of this graph.
        return checkNotNull(PsiTreeUtil.findChildOfType(file, DotNodeId::class.java)).nameIdentifier
    }
}
