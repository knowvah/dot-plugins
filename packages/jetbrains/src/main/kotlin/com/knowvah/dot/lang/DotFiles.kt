// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.openapi.vfs.VirtualFile

/**
 * What a DOT file is: one named `.dot` or `.gv`, in any case. Everything in the plugin asks here, by name, so the
 * preview and the explorer work whichever plugin owns the file type and its highlighting.
 */
object DotFiles {
    private val EXTENSIONS = setOf("dot", "gv")

    /**
     * From this size on a file's preview may be slow: it opens with the editor only, and the explorer is offered.
     * As `LARGE_FILE_BYTES` in `packages/vscode/src/explorer-offer.ts`.
     */
    const val LARGE_FILE_BYTES = 500_000L

    fun isDot(name: String): Boolean = name.substringAfterLast('.', "").lowercase() in EXTENSIONS

    fun isDot(file: VirtualFile): Boolean = !file.isDirectory && isDot(file.name)
}
