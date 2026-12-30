// SPDX-License-Identifier: MIT
/**
 * "Did you mean": the known name nearest to an unknown one. The same rule as `packages/language/src/distance.ts`,
 * so both editors offer the same fix.
 */
package com.knowvah.dot.inspections

import kotlin.math.abs

/** The largest edit distance at which a name is still offered. */
const val MAX_DISTANCE = 2

/** True when the two characters that end at [row] in [a] and at [column] in [b] are the same pair, swapped. */
private fun isSwap(a: String, row: Int, b: String, column: Int): Boolean =
    row > 1 && column > 1 && a[row - 1] == b[column - 2] && a[row - 2] == b[column - 1]

/**
 * One row of the table: the distances from the first [row] characters of [a] to every prefix of [b].
 * [rows] holds the two rows before it, the nearer one last.
 */
private fun nextRow(rows: Pair<IntArray, IntArray>, a: String, row: Int, b: String): IntArray {
    val (beforePrevious, previous) = rows
    val current = IntArray(b.length + 1)
    current[0] = row
    for (column in 1..b.length) {
        val cost = if (a[row - 1] == b[column - 1]) 0 else 1
        val edits = minOf(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + cost)
        current[column] = if (isSwap(a, row, b, column)) minOf(edits, beforePrevious[column - 2] + 1) else edits
    }
    return current
}

/**
 * How many edits turn [a] into [b]. An edit inserts, deletes or replaces one character, or swaps two that stand
 * side by side: `widht` is one edit from `width`. This is the "optimal string alignment" distance; plain
 * Levenshtein counts a swap as two and so puts `weight` as near to `widht` as `width`.
 */
fun distance(a: String, b: String): Int {
    var rows = IntArray(0) to IntArray(b.length + 1) { it }
    for (row in 1..a.length) rows = rows.second to nextRow(rows, a, row, b)
    return rows.second[b.length]
}

/**
 * The candidate nearest to [name], letter case ignored, at a distance of [max] at most; null when there is none.
 * Of several at the same distance, the first in the order of [candidates] wins.
 */
fun nearest(name: String, candidates: List<String>, max: Int = MAX_DISTANCE): String? {
    val wanted = name.lowercase()
    var best: String? = null
    var bestDistance = max + 1
    for (candidate in candidates) {
        // The distance is never less than the difference in length.
        if (abs(candidate.length - wanted.length) >= bestDistance) continue
        val found = distance(wanted, candidate.lowercase())
        if (found < bestDistance) {
            best = candidate
            bestDistance = found
        }
    }
    return best
}
