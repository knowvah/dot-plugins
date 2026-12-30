// SPDX-License-Identifier: MIT
package com.knowvah.dot.inspections

import com.knowvah.dot.lang.model.DotMessages
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.GraphKind

private const val DIRECTED = "->"
private const val UNDIRECTED = "--"

/** `--` in a digraph and `->` in a graph. A text without `graph` or `digraph` has no wrong operator. */
fun edgeOperatorFindings(model: DotModel): List<DotFinding> {
    val kind = model.kind ?: return emptyList()
    val wanted = if (kind == GraphKind.DIGRAPH) DIRECTED else UNDIRECTED
    val message = DotMessages.message(if (kind == GraphKind.DIGRAPH) "edge-operator.directed" else "edge-operator.undirected")
    return model.edgeOps.filter { it.op != wanted }.map { DotFinding(it.start, it.end, message, replacement(wanted)) }
}

/** The check `edge-operator`, registered in `plugin.xml` as `DotEdgeOperator`. */
class DotEdgeOperatorInspection : DotInspection() {
    override fun findings(model: DotModel): List<DotFinding> = edgeOperatorFindings(model)
}
