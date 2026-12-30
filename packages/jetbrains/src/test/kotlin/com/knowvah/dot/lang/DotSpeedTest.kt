package com.knowvah.dot.lang

import com.intellij.testFramework.ParsingTestCase
import com.knowvah.dot.inspections.DotFinding
import com.knowvah.dot.inspections.edgeOperatorFindings
import com.knowvah.dot.inspections.invalidColorFindings
import com.knowvah.dot.inspections.invalidValueFindings
import com.knowvah.dot.inspections.misplacedAttributeFindings
import com.knowvah.dot.inspections.unknownAttributeFindings
import com.knowvah.dot.lang.model.DotModel
import com.knowvah.dot.lang.model.parsedOf

/** The size of the generated text, in bytes; it is ASCII, so in characters too. */
private const val TEXT_BYTES = 500_000

/** What the test asserts. The target on a quiet machine is 150 ms; the bound leaves room for a busy one. */
private const val BOUND_MS = 1_000L
/** More runs than the TypeScript test has: a virtual machine is slow until it has run the code a few times. */
private const val RUNS = 10
private const val NODES_PER_CLUSTER = 20
private const val NANOS_PER_MS = 1_000_000.0
private val SHAPES = listOf("box", "ellipse", "cylinder", "diamond")
private val COLORS = listOf("lightyellow", "\"#e0f0ff\"", "\"0.6 0.2 1\"", "gray90")

/** The five checks, as the plain functions the inspections call. */
private val CHECKS: List<(DotModel) -> List<DotFinding>> =
    listOf(::edgeOperatorFindings, ::unknownAttributeFindings, ::misplacedAttributeFindings, ::invalidValueFindings, ::invalidColorFindings)

private fun cluster(index: Int): String {
    val lines = mutableListOf("  subgraph cluster_$index {", "    label=\"Group $index\"; style=rounded; color=gray40;")
    for (node in 0 until NODES_PER_CLUSTER) {
        val name = "n${index}_$node"
        val shape = SHAPES[node % SHAPES.size]
        val fill = COLORS[(index + node) % COLORS.size]
        lines += "    $name [label=\"Step $node\", shape=$shape, style=filled, fillcolor=$fill];"
        if (node > 0) lines += "    n${index}_${node - 1} -> $name [weight=$node, color=\"red:blue\"];"
    }
    if (index > 0) lines += "    n${index - 1}_0 -> n${index}_0 [style=dashed, constraint=false];"
    return "${lines.joinToString("\n")}\n  }\n"
}

/**
 * A digraph of clusters of nodes with attributes and edges, at least [bytes] long: the rules of `speed.test.ts`
 * in `packages/language/src`. No real graph is used.
 */
private fun generate(bytes: Int): String {
    val text = StringBuilder(bytes + bytes / 100).append("digraph generated {\n  rankdir=LR;\n  node [fontname=\"Helvetica\"];\n")
    var size = 0
    var index = 0
    while (size < bytes) {
        val part = cluster(index++)
        text.append(part)
        size += part.length
    }
    return text.append("}\n").toString()
}

/** Lexes, parses, builds the model and runs the five checks: what the IDE does for a file after an edit. */
private fun check(text: String): Pair<DotModel, List<DotFinding>> {
    val (_, model) = parsedOf(text)
    return model to CHECKS.flatMap { it(model) }
}

/** A large file stays fast. The number goes into the decision journal: the test prints its times. */
class DotSpeedTest : ParsingTestCase("", "gv", DotParserDefinition()) {
    override fun getTestDataPath(): String = SharedFixtures.root.toString()

    private val text = generate(TEXT_BYTES)

    fun testTheGraphIsTheSizeItSaysAndHasNoProblems() {
        assertTrue(text.length >= TEXT_BYTES)
        assertTrue(text.length < TEXT_BYTES * 1.01)

        val (model, findings) = check(text)

        assertEquals(emptyList<DotFinding>(), findings)
        assertTrue(model.nodes.size > 10_000)
        assertTrue(model.sites.size > 20_000)
    }

    fun testTheGraphIsParsedAndCheckedWithinTheBoundInTheBestOfItsRuns() {
        val times = (1..RUNS).map {
            val started = System.nanoTime()
            check(text)
            (System.nanoTime() - started) / NANOS_PER_MS
        }

        System.err.println("DOT_LANGUAGE_SPEED parse + model + five checks: ${times.joinToString { "%.1f".format(it) }} ms")
        assertTrue("best of $times ms", times.min() < BOUND_MS)
    }
}
