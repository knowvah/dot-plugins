// SPDX-License-Identifier: MIT
package com.knowvah.dot.psi

import com.intellij.extapi.psi.ASTWrapperPsiElement
import com.intellij.lang.ASTNode

/** One identifier, numeral or string, or strings joined by `+`: a name, a port or a value. */
class DotId(node: ASTNode) : ASTWrapperPsiElement(node)
