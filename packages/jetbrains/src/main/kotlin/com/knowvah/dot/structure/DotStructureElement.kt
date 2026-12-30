// SPDX-License-Identifier: MIT
package com.knowvah.dot.structure

import com.intellij.icons.AllIcons
import com.intellij.ide.projectView.PresentationData
import com.intellij.ide.structureView.StructureViewTreeElement
import com.intellij.ide.util.treeView.smartTree.SortableTreeElement
import com.intellij.ide.util.treeView.smartTree.TreeElement
import com.intellij.navigation.ItemPresentation
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.psi.PsiElement
import com.intellij.psi.util.PsiTreeUtil
import com.knowvah.dot.lang.DotFile
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.psi.DotGraph
import com.knowvah.dot.psi.DotId
import com.knowvah.dot.psi.DotSubgraph
import javax.swing.Icon

/** What stands for a name that is the empty string. */
private const val EMPTY_NAME = "\"\""

private val ICONS: Map<OutlineKind, Icon> = mapOf(
    OutlineKind.GRAPH to AllIcons.FileTypes.Diagram,
    OutlineKind.CLUSTER to AllIcons.Nodes.Package,
    OutlineKind.SUBGRAPH to AllIcons.Nodes.Folder,
    OutlineKind.NODE to AllIcons.Nodes.Tag,
)

private val PSI_CLASSES: Map<OutlineKind, Class<out PsiElement>> = mapOf(
    OutlineKind.GRAPH to DotGraph::class.java,
    OutlineKind.CLUSTER to DotSubgraph::class.java,
    OutlineKind.SUBGRAPH to DotSubgraph::class.java,
    OutlineKind.NODE to DotId::class.java,
)

/**
 * One line of the structure view: the file at the top ([entry] is null), under it the entries of the outline.
 * Its value is the piece of the tree the entry stands for, which is how the view finds the entry of the cursor.
 */
class DotStructureElement private constructor(
    private val file: DotFile,
    val entry: OutlineEntry?,
    private val psi: PsiElement,
) : StructureViewTreeElement, SortableTreeElement {
    constructor(file: DotFile) : this(file, null, file)

    override fun getValue(): PsiElement = psi

    override fun getAlphaSortKey(): String = entry?.name ?: file.name

    override fun getPresentation(): ItemPresentation {
        val shown = entry ?: return PresentationData(file.name, null, file.getIcon(0), null)
        return PresentationData(shown.name.ifEmpty { EMPTY_NAME }, null, ICONS.getValue(shown.kind), null)
    }

    /** The file reads its outline anew each time; an entry gives the children it was made with. */
    override fun getChildren(): Array<TreeElement> {
        val entries = entry?.children ?: outline(file.node, DotModel.of(file))
        return entries.mapNotNull { child -> psiOf(child)?.let { DotStructureElement(file, child, it) } }.toTypedArray()
    }

    private fun psiOf(child: OutlineEntry): PsiElement? =
        PsiTreeUtil.findElementOfClassAtRange(file, child.rangeStart, child.rangeEnd, PSI_CLASSES.getValue(child.kind))

    /** Moves the cursor to the name of the entry. */
    override fun navigate(requestFocus: Boolean) {
        val virtualFile = file.virtualFile ?: return
        if (psi.isValid) OpenFileDescriptor(file.project, virtualFile, entry?.start ?: 0).navigate(requestFocus)
    }

    override fun canNavigate(): Boolean = psi.isValid && file.virtualFile != null

    override fun canNavigateToSource(): Boolean = canNavigate()
}
