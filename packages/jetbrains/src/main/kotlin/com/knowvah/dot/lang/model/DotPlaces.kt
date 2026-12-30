// SPDX-License-Identifier: MIT
/**
 * Where an attribute can be written, and the rules that tell one place from another. Plain functions over strings
 * and enums, as in `packages/language/src/model.ts` and `diagnostics.ts`; `contracts.md` states the rules.
 */
package com.knowvah.dot.lang.model

private const val CLUSTER_PREFIX = "cluster"

/** The words Graphviz reads as true; a number is true when it is not zero. */
private val TRUE_WORDS = setOf("true", "yes")

/** A place, under the name the attribute table gives it. */
enum class DotPlace(val id: String) {
    GRAPH("graph"),
    CLUSTER("cluster"),
    SUBGRAPH("subgraph"),
    NODE("node"),
    EDGE("edge"),
    ;

    companion object {
        private val BY_ID = entries.associateBy { it.id }

        fun of(id: String): DotPlace = requireNotNull(BY_ID[id]) { "Unknown place \"$id\"" }
    }
}

/** An attribute fits a place when it applies to one of these. */
private val FITTING: Map<DotPlace, List<DotPlace>> = mapOf(
    DotPlace.GRAPH to listOf(DotPlace.GRAPH),
    DotPlace.CLUSTER to listOf(DotPlace.CLUSTER, DotPlace.SUBGRAPH),
    DotPlace.SUBGRAPH to listOf(DotPlace.GRAPH, DotPlace.CLUSTER, DotPlace.SUBGRAPH),
    DotPlace.NODE to listOf(DotPlace.NODE),
    DotPlace.EDGE to listOf(DotPlace.EDGE),
)

/** True when an attribute that applies to [appliesTo] can be written at [place]. */
fun fitsPlace(place: DotPlace, appliesTo: List<DotPlace>): Boolean = FITTING.getValue(place).any { it in appliesTo }

/** True for the name of a cluster: it starts with `cluster`, in any letter case. */
fun isClusterName(name: String): Boolean = name.lowercase().startsWith(CLUSTER_PREFIX)

/** Graphviz's reading of a boolean value. What it does not know is false. */
fun isTrueValue(value: String?): Boolean {
    if (value == null) return false
    if (value.lowercase() in TRUE_WORDS) return true
    val digits = value.takeWhile { it in '0'..'9' }
    return digits.any { it != '0' }
}
