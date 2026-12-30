// SPDX-License-Identifier: MIT
package com.knowvah.dot.navigation

import com.intellij.lang.refactoring.NamesValidator
import com.intellij.openapi.project.Project
import com.knowvah.dot.lang.DotTokenKind

/**
 * Which names a node can be renamed to: any that is not empty and can be written in DOT, since a rename writes
 * the quotes a name needs. A keyword is such a name too; it is written in quotes.
 */
class DotNamesValidator : NamesValidator {
    override fun isKeyword(name: String, project: Project?): Boolean = name.lowercase() in DotTokenKind.KEYWORDS

    override fun isIdentifier(name: String, project: Project?): Boolean = name.isNotEmpty() && canBeWritten(name)
}
