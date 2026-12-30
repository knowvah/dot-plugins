// SPDX-License-Identifier: MIT
/**
 * The elements of a DOT file's tree, one class per kind of node in `DotElementTypes`, apart from [DotNodeId] and
 * [DotId], which have files of their own. They hold no logic: what reads a DOT file works on the tree's kinds.
 */
package com.knowvah.dot.psi

import com.intellij.extapi.psi.ASTWrapperPsiElement
import com.intellij.lang.ASTNode

/** `strict? (graph | digraph) id? body`. */
class DotGraph(node: ASTNode) : ASTWrapperPsiElement(node)

/** `{ statements }`, of a graph or a subgraph. */
class DotBody(node: ASTNode) : ASTWrapperPsiElement(node)

/** `(subgraph id?)? body`. */
class DotSubgraph(node: ASTNode) : ASTWrapperPsiElement(node)

/** `(graph | node | edge) [...]`. */
class DotAttributeStatement(node: ASTNode) : ASTWrapperPsiElement(node)

/** `name = value`, in a body or in a list. */
class DotAttribute(node: ASTNode) : ASTWrapperPsiElement(node)

/** One or more node ids, with optional lists. */
class DotNodeStatement(node: ASTNode) : ASTWrapperPsiElement(node)

/** Node ids and subgraphs joined by edge operators, with optional lists. */
class DotEdgeStatement(node: ASTNode) : ASTWrapperPsiElement(node)

/** A subgraph on its own, with optional lists. */
class DotSubgraphStatement(node: ASTNode) : ASTWrapperPsiElement(node)

/** `[ attributes ]`. */
class DotAttributeList(node: ASTNode) : ASTWrapperPsiElement(node)

/** What follows the graph's closing brace, which Graphviz does not read. */
class DotTrailing(node: ASTNode) : ASTWrapperPsiElement(node)
