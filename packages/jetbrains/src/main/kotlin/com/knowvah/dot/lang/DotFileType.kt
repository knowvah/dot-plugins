// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.icons.AllIcons
import com.intellij.openapi.fileTypes.LanguageFileType
import javax.swing.Icon

/**
 * The type of a `.dot` or `.gv` file. `plugin.xml` registers it with the two extensions, and repeats [getName].
 *
 * The name is not "DOT" or "Graphviz DOT": the IDE keeps file types by name, and other plugins have those. Users
 * see the display name. Another plugin may still own the two extensions; what the preview and the explorer open is
 * decided by `DotFiles`, by the file's name.
 */
object DotFileType : LanguageFileType(DotLanguage) {
    override fun getName(): String = "KnowvahDOT"

    override fun getDisplayName(): String = "DOT"

    override fun getDescription(): String = "Graphviz DOT graph"

    override fun getDefaultExtension(): String = "dot"

    override fun getIcon(): Icon = AllIcons.FileTypes.Diagram
}
