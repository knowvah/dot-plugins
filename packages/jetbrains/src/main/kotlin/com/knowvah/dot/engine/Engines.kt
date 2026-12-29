// SPDX-License-Identifier: MIT
package com.knowvah.dot.engine

/**
 * The layout engines, as `packages/vscode/src/preview.ts` has them. The engine fails on any other name, so a name
 * from a comment, a setting or stored state is checked against this list before use.
 */
object Engines {
    const val DEFAULT = "dot"

    /** In the order the pickers show them. The last three draw the positions already in the file. */
    val BUILTIN: List<String> =
        listOf(DEFAULT, "neato", "fdp", "sfdp", "circo", "twopi", "osage", "patchwork", "nop", "nop1", "nop2")

    fun isBuiltin(name: String): Boolean = name in BUILTIN

    /** As `normalizeEngine` in `packages/core/src/shared.ts`: engine names are lowercase. */
    fun normalize(name: String): String = name.trim(::isJsSpace).lowercase()
}

/**
 * What JavaScript's `trim()` and `\s` count as space. Kotlin's own `trim()` differs: it keeps a byte order mark and
 * drops some control characters, and the directive has to be found exactly where the VS Code extension finds it.
 */
internal const val JS_SPACE = "\t\n\u000B\u000C\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF"

private val JS_SPACE_SET = Regex("[$JS_SPACE]")

internal fun isJsSpace(char: Char): Boolean = JS_SPACE_SET.matches(char.toString())
