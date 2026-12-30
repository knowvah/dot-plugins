// SPDX-License-Identifier: MIT
/**
 * The DOT lexer: any text in, tokens out that cover it completely. It never fails; what it cannot read is a bad
 * character, and a string or comment without its end is one token to the end of the text.
 *
 * It mirrors `packages/language/src/lexer.ts` rule for rule, function for function, and the shared fixtures hold the
 * two together. Read that file's header for where the rules come from. A token depends on the text from its start
 * on and on nothing before it, so the IDE can start the lexer again at any token.
 */
package com.knowvah.dot.lang

import com.intellij.lexer.LexerBase
import com.intellij.psi.tree.IElementType

private const val BYTE_ORDER_MARK = 0xfeff
private const val LAST_ASCII = 0x7f

/** What [DotScanner] reads past the end of the text: no character. */
private const val NONE = -1

private val PUNCTUATION: Map<Char, DotTokenKind> = mapOf(
    '{' to DotTokenKind.LEFT_BRACE,
    '}' to DotTokenKind.RIGHT_BRACE,
    '[' to DotTokenKind.LEFT_BRACKET,
    ']' to DotTokenKind.RIGHT_BRACKET,
    '=' to DotTokenKind.EQUALS,
    ';' to DotTokenKind.SEMICOLON,
    ',' to DotTokenKind.COMMA,
    ':' to DotTokenKind.COLON,
    '+' to DotTokenKind.PLUS,
)

/** A piece of the text. Offsets are UTF-16 code units, as in the TypeScript lexer; `end` is exclusive. */
data class DotToken(val kind: DotTokenKind, val start: Int, val end: Int)

private fun isDigit(code: Int): Boolean = code in '0'.code..'9'.code

/** Graphviz's LETTER: an ASCII letter, an underscore, or any code unit above ASCII. */
private fun isLetter(code: Int): Boolean =
    code > LAST_ASCII || code == '_'.code || code in 'a'.code..'z'.code || code in 'A'.code..'Z'.code

private fun isNamePart(code: Int): Boolean = isLetter(code) || isDigit(code)

/** A keyword is ASCII letters only, so lower-casing cannot turn another letter into one of its letters. */
private fun wordKind(word: CharSequence): DotTokenKind {
    if (!word.all { it in 'a'..'z' || it in 'A'..'Z' }) return DotTokenKind.IDENTIFIER
    return DotTokenKind.KEYWORDS[word.toString().lowercase()] ?: DotTokenKind.IDENTIFIER
}

/** Finds the tokens of the first [limit] characters of [text]. Past the limit there is no text. */
class DotScanner(private val text: CharSequence, private val limit: Int = text.length) {
    private fun at(index: Int): Int = if (index < limit) text[index].code else NONE

    /** Where [needle] first starts at or after [from], whole before the limit; -1 when it does not. */
    private fun find(needle: String, from: Int): Int {
        for (index in from..limit - needle.length) {
            if (needle.indices.all { text[index + it] == needle[it] }) return index
        }
        return -1
    }

    /**
     * White space: a space, a tab, a line end, or a byte order mark that no letter or digit follows (one that a
     * letter or digit follows starts a name, as in Graphviz).
     */
    private fun isSpaceAt(index: Int): Boolean {
        val code = at(index)
        if (code == ' '.code || code == '\t'.code || code == '\n'.code || code == '\r'.code) return true
        return code == BYTE_ORDER_MARK && !isNamePart(at(index + 1))
    }

    private fun whitespaceEnd(start: Int): Int {
        var index = start + 1
        while (index < limit && isSpaceAt(index)) index++
        return index
    }

    private fun nameEnd(start: Int): Int {
        var index = start + 1
        while (isNamePart(at(index))) index++
        return index
    }

    private fun digitsEnd(start: Int): Int {
        var index = start
        while (isDigit(at(index))) index++
        return index
    }

    /**
     * The end of the numeral at [start], or [start] when none begins there: an optional minus, then digits with an
     * optional dot and more digits, or a dot and digits.
     */
    private fun numeralEnd(start: Int): Int {
        val first = if (at(start) == '-'.code) start + 1 else start
        if (at(first) == '.'.code) {
            val end = digitsEnd(first + 1)
            return if (end == first + 1) start else end
        }
        val whole = digitsEnd(first)
        if (whole == first) return start
        return if (at(whole) == '.'.code) digitsEnd(whole + 1) else whole
    }

    /** After the closing quote, or the end of the text. A backslash takes the next code unit with it. */
    private fun quotedStringEnd(start: Int): Int {
        var index = start + 1
        while (index < limit) {
            val code = at(index)
            if (code == '"'.code) return index + 1
            index += if (code == '\\'.code) 2 else 1
        }
        return limit
    }

    /** After the `>` that balances the opening `<`, or the end of the text. */
    private fun htmlStringEnd(start: Int): Int {
        var depth = 0
        for (index in start until limit) {
            val code = at(index)
            if (code == '<'.code) depth++ else if (code == '>'.code && --depth == 0) return index + 1
        }
        return limit
    }

    /** Up to the line's `\n`, or the end of the text; the `\r` of a `\r\n` is left out. */
    private fun lineEnd(start: Int): Int {
        val newline = find("\n", start)
        if (newline < 0) return limit
        return if (at(newline - 1) == '\r'.code) newline - 1 else newline
    }

    private fun blockCommentEnd(start: Int): Int {
        val close = find("*/", start + 2)
        return if (close < 0) limit else close + 2
    }

    private fun slashToken(start: Int): DotToken = when (at(start + 1)) {
        '/'.code -> DotToken(DotTokenKind.LINE_COMMENT, start, lineEnd(start))
        '*'.code -> DotToken(DotTokenKind.BLOCK_COMMENT, start, blockCommentEnd(start))
        else -> DotToken(DotTokenKind.BAD_CHARACTER, start, start + 1)
    }

    private fun minusToken(start: Int): DotToken = when (at(start + 1)) {
        '>'.code -> DotToken(DotTokenKind.DIRECTED_EDGE, start, start + 2)
        '-'.code -> DotToken(DotTokenKind.UNDIRECTED_EDGE, start, start + 2)
        else -> numeralOrBad(start)
    }

    private fun numeralOrBad(start: Int): DotToken {
        val end = numeralEnd(start)
        return if (end > start) DotToken(DotTokenKind.NUMERAL, start, end) else DotToken(DotTokenKind.BAD_CHARACTER, start, start + 1)
    }

    /** The token that starts with a character that is no white space and no letter. */
    private fun symbolToken(start: Int): DotToken = when (text[start]) {
        '"' -> DotToken(DotTokenKind.QUOTED_STRING, start, quotedStringEnd(start))
        '<' -> DotToken(DotTokenKind.HTML_STRING, start, htmlStringEnd(start))
        '/' -> slashToken(start)
        '#' -> DotToken(DotTokenKind.HASH_COMMENT, start, lineEnd(start))
        '-' -> minusToken(start)
        else -> PUNCTUATION[text[start]]?.let { DotToken(it, start, start + 1) } ?: numeralOrBad(start)
    }

    /** The token that starts at [start], which must be before the limit. */
    fun tokenAt(start: Int): DotToken {
        if (isSpaceAt(start)) return DotToken(DotTokenKind.WHITESPACE, start, whitespaceEnd(start))
        if (!isLetter(at(start))) return symbolToken(start)
        val end = nameEnd(start)
        return DotToken(wordKind(text.subSequence(start, end)), start, end)
    }

    /** Every token from [start] to the limit, in order: each starts where the one before ends. */
    fun tokens(start: Int = 0): List<DotToken> {
        val found = mutableListOf<DotToken>()
        var position = start
        while (position < limit) {
            found += tokenAt(position)
            position = found.last().end
        }
        return found
    }
}

/** The scanner as the platform's lexer. It keeps no state but its place: every token can be a starting point. */
class DotLexer : LexerBase() {
    private var buffer: CharSequence = ""
    private var bufferEnd = 0
    private var scanner = DotScanner(buffer)
    private var token: DotToken? = null

    override fun start(buffer: CharSequence, startOffset: Int, endOffset: Int, initialState: Int) {
        this.buffer = buffer
        bufferEnd = endOffset
        scanner = DotScanner(buffer, endOffset)
        locate(startOffset)
    }

    private fun locate(offset: Int) {
        token = if (offset < bufferEnd) scanner.tokenAt(offset) else null
    }

    override fun getState(): Int = 0

    override fun getTokenType(): IElementType? = token?.let { DotTokenTypes.of(it.kind) }

    override fun getTokenStart(): Int = token?.start ?: bufferEnd

    override fun getTokenEnd(): Int = token?.end ?: bufferEnd

    override fun advance() = locate(tokenEnd)

    override fun getBufferSequence(): CharSequence = buffer

    override fun getBufferEnd(): Int = bufferEnd
}
