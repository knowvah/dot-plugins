// SPDX-License-Identifier: MIT
package com.knowvah.dot.structure

import com.intellij.ide.structureView.StructureViewBuilder
import com.intellij.ide.structureView.StructureViewModel
import com.intellij.ide.structureView.StructureViewModelBase
import com.intellij.ide.structureView.StructureViewTreeElement
import com.intellij.ide.structureView.TreeBasedStructureViewBuilder
import com.intellij.ide.util.treeView.smartTree.Sorter
import com.intellij.lang.PsiStructureViewFactory
import com.intellij.openapi.editor.Editor
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiFile
import com.knowvah.dot.lang.DotFile
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.psi.DotGraph
import com.knowvah.dot.psi.DotId
import com.knowvah.dot.psi.DotSubgraph

/**
 * The structure view of a DOT file: the graph, its clusters and subgraphs, and each node where it is first
 * written. The entry of the cursor is the node when the cursor is on the place where it is listed, else the
 * block the cursor is in.
 */
class DotStructureViewModel(private val file: DotFile, editor: Editor?) :
    StructureViewModelBase(file, editor, DotStructureElement(file)), StructureViewModel.ElementInfoProvider {
    init {
        withSorters(Sorter.ALPHA_SORTER)
    }

    override fun isSuitable(element: PsiElement?): Boolean = when (element) {
        is DotGraph, is DotSubgraph -> true
        is DotId -> element.textRange.startOffset in nodeStarts(outline(file.node, DotModel.of(file)))
        else -> false
    }

    override fun isAlwaysShowsPlus(element: StructureViewTreeElement): Boolean = false

    override fun isAlwaysLeaf(element: StructureViewTreeElement): Boolean =
        (element as? DotStructureElement)?.entry?.kind == OutlineKind.NODE
}

/** Gives the IDE the structure view of a DOT file. */
class DotStructureViewFactory : PsiStructureViewFactory {
    override fun getStructureViewBuilder(psiFile: PsiFile): StructureViewBuilder? {
        if (psiFile !is DotFile) return null
        return object : TreeBasedStructureViewBuilder() {
            override fun createStructureViewModel(editor: Editor?): StructureViewModel = DotStructureViewModel(psiFile, editor)
        }
    }
}
