// SPDX-License-Identifier: MIT
package com.knowvah.dot.explorer

import com.intellij.openapi.fileTypes.ex.FakeFileType
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.LightVirtualFile

/** The type of an explorer tab's file. Binary, so no text editor and no other plugin's editor takes it. */
object ExplorerFileType : FakeFileType() {
    override fun getName(): String = "DOT Explorer"

    override fun getDescription(): String = "DOT explorer tab"

    override fun isMyFileType(file: VirtualFile): Boolean = file is ExplorerVirtualFile
}

/**
 * What an explorer tab shows, as far as the IDE is concerned: a file in memory that stands for [source]. Two of
 * them for the same source are equal, so the IDE keeps one tab per file and selects it when it is opened again.
 *
 * It is in no file system, so the tab is not opened again with the project: as VS Code's panel is not.
 */
class ExplorerVirtualFile(val source: VirtualFile) : LightVirtualFile("$TITLE_PREFIX${source.name}", ExplorerFileType, "") {
    /** What the tab says: the name, and the engine once one has placed the nodes. */
    @Volatile
    var title: String = name

    init {
        isWritable = false
    }

    override fun getPresentableName(): String = title

    override fun equals(other: Any?): Boolean = other is ExplorerVirtualFile && other.source == source

    override fun hashCode(): Int = source.hashCode()

    companion object {
        /** As the panel's title in `packages/vscode/src/explorer-panel.ts`. */
        const val TITLE_PREFIX = "Explore "
    }
}
