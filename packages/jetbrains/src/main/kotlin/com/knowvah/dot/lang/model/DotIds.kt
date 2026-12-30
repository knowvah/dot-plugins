// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang.model

import com.knowvah.dot.lang.DotScanner
import com.knowvah.dot.lang.DotToken
import com.knowvah.dot.lang.DotTokenKind
import com.knowvah.dot.lang.isUnterminated

private const val QUOTE = '"'
private const val BACKSLASH = '\\'

/**
 * The rules for names and values. An id is written in several ways (`a`, `"a"`, `"a" + ""`); what it stands for
 * is its text. Plain functions, the same as in `packages/language/src/ids.ts` and with its test cases.
 */
object DotIds {
    /** A string with its first character and, when it has its end, its last one cut off. */
    private fun inner(source: String, kind: DotTokenKind): String =
        source.substring(1, if (isUnterminated(kind, source)) source.length else source.length - 1)

    /** The text of one quoted string: `\"` is a quote, a backslash before a newline joins two lines, the rest stays. */
    private fun unquote(source: String): String {
        val inner = inner(source, DotTokenKind.QUOTED_STRING)
        val text = StringBuilder(inner.length)
        var index = 0
        while (index < inner.length) {
            val escaped = if (inner[index] == BACKSLASH) inner.getOrNull(index + 1) else null
            when (escaped) {
                QUOTE -> text.append(QUOTE)
                '\n' -> Unit
                null -> text.append(inner[index])
                else -> text.append(BACKSLASH).append(escaped)
            }
            index += if (escaped == null) 1 else 2
        }
        return text.toString()
    }

    private fun stringTokens(raw: String): List<DotToken> =
        DotScanner(raw).tokens().filter { it.kind == DotTokenKind.QUOTED_STRING || it.kind == DotTokenKind.HTML_STRING }

    /** True when the id is one HTML string. Such a name or value is left as it is everywhere. */
    fun isHtmlId(raw: String): Boolean = raw.startsWith('<') && stringTokens(raw).size == 1

    /**
     * The text an id stands for: the id without its quotes, with `\"` unescaped; strings joined by `+` are one
     * text. An identifier or a numeral is its own text, and so is an HTML string on its own, brackets included.
     * [raw] is the source of the whole id.
     */
    fun idText(raw: String): String {
        val first = raw.firstOrNull()
        if (first != QUOTE && first != '<') return raw
        val parts = stringTokens(raw)
        if (parts.size == 1 && first == '<') return raw
        return parts.joinToString("") { part ->
            val source = raw.substring(part.start, part.end)
            if (part.kind == DotTokenKind.QUOTED_STRING) unquote(source) else inner(source, DotTokenKind.HTML_STRING)
        }
    }

    /**
     * A name as it is written in DOT: as it is when it is a numeral or an identifier that is no keyword, in quotes
     * otherwise. The lexer decides, so what is written always reads back as one id.
     *
     * A name with a backslash right before a quote, or at its end, has no spelling in DOT; `idText` of the result
     * then differs from the name, which is how a caller can tell.
     */
    fun quoteIfNeeded(name: String): String {
        val only = DotScanner(name).tokens().singleOrNull()?.kind
        if (only == DotTokenKind.IDENTIFIER || only == DotTokenKind.NUMERAL) return name
        return "$QUOTE${name.replace("$QUOTE", "$BACKSLASH$QUOTE")}$QUOTE"
    }
}
