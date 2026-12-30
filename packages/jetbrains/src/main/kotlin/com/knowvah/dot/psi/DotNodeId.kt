// SPDX-License-Identifier: MIT
package com.knowvah.dot.psi

import com.intellij.extapi.psi.ASTWrapperPsiElement
import com.intellij.lang.ASTNode

/** `id (: id (: id)?)?`: a node where a statement names it, with an optional port and compass point. */
class DotNodeId(node: ASTNode) : ASTWrapperPsiElement(node)
