// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.extapi.psi.PsiFileBase
import com.intellij.openapi.fileTypes.FileType
import com.intellij.psi.FileViewProvider

/** A `.dot` or `.gv` file as a tree. */
class DotFile(viewProvider: FileViewProvider) : PsiFileBase(viewProvider, DotLanguage) {
    override fun getFileType(): FileType = viewProvider.fileType

    override fun toString(): String = "DOT file"
}
