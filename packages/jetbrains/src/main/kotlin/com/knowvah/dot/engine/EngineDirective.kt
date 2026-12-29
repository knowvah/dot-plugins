// SPDX-License-Identifier: MIT
/**
 * Which engine lays a file out: a port of the pure rules in `packages/vscode/src/preview.ts`. The two are held
 * together by `src/test/resources/engine-cases.json`, which both languages' tests read. No IDE classes here.
 */
package com.knowvah.dot.engine

/**
 * An engine named in a file's leading line comments, such as `// engine: neato` or `# engine = fdp`, and where
 * it is. The line is 0-based; the columns are 0-based UTF-16 units, the end after the last character.
 */
data class EngineDirective(val engine: String, val line: Int, val start: Int, val end: Int)

/** A remembered engine that differs from the one the file declares. */
data class EngineConflict(val directive: EngineDirective, val override: String)

// JavaScript's /\bengine\s*[:=]\s*([A-Za-z][A-Za-z0-9]*)/i. `\b` before a letter means "no word character before
// it", and `\s` is JavaScript's set of spaces, both spelled out because Java's differ.
private val DIRECTIVE =
    Regex("(?<![A-Za-z0-9_])engine[$JS_SPACE]*[:=][$JS_SPACE]*([A-Za-z][A-Za-z0-9]*)", RegexOption.IGNORE_CASE)

private fun isLineComment(line: String): Boolean = line.startsWith("//") || line.startsWith("#")

/** The first known engine on this comment line, if the first thing that looks like a directive names one. */
private fun directiveOn(rawLine: String, line: Int): EngineDirective? {
    val match = DIRECTIVE.find(rawLine) ?: return null
    val engine = Engines.normalize(match.groupValues[1])
    if (!Engines.isBuiltin(engine)) return null
    return EngineDirective(engine, line, match.range.first, match.range.last + 1)
}

/**
 * The directive in the text's leading line comments. Looking stops at the first line of graph content, so only a
 * header comment counts. Null if there is none, or none that names a known engine.
 *
 * Reads no further than that line, so a large file costs no more than a small one.
 */
fun findEngineDirective(text: CharSequence): EngineDirective? {
    for ((index, rawLine) in text.splitToSequence('\n').withIndex()) {
        val trimmed = rawLine.trim(::isJsSpace)
        if (trimmed.isEmpty()) continue
        if (!isLineComment(trimmed)) return null
        directiveOn(rawLine, index)?.let { return it }
    }
    return null
}

/** The conflict, when the file declares an engine and a different one is remembered for it. */
fun engineConflict(text: CharSequence, override: String?): EngineConflict? {
    if (override == null) return null
    val directive = findEngineDirective(text) ?: return null
    return if (directive.engine == override) null else EngineConflict(directive, override)
}

/** The remembered engine, else the file's directive, else the setting. */
fun resolveEngine(override: String?, directive: String?, fallback: String): String = override ?: directive ?: fallback
