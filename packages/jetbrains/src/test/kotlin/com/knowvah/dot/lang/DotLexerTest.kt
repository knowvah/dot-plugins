package com.knowvah.dot.lang

import com.intellij.psi.TokenType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random

private const val RANDOM_TEXTS = 1_000
private const val RANDOM_SEED = 20_261_229L
private const val LONGEST_RANDOM_TEXT = 40

/** Pieces that meet in odd ways: openers without their end, a backslash before a quote, a byte order mark. */
private val PIECES = listOf(
    "\"", "\\", "<", ">", "/", "*", "/*", "*/", "//", "#", "-", "->", "--", ".", "0", "9", "12", "a", "Z", "_", "é",
    "\uFEFF", "\uD83D\uDE00", "{", "}", "[", "]", "=", ";", ",", ":", "+", " ", "\t", "\n", "\r", "\r\n", "@", "&",
    "graph", "DiGraph", "strict", "subgraph", "node", "edge", "node1",
)

/** A token as the fixtures write it: `[type, start, end]`. */
private fun List<DotToken>.asRows(): List<List<Any>> = map { listOf(it.kind.typeName, it.start, it.end) }

private fun expectedRows(case: FixtureCase): List<List<Any>> =
    case.expected.asJsonArray.map { row -> row.asJsonArray.let { listOf(it[0].asString, it[1].asInt, it[2].asInt) } }

/** What the platform's lexer gives from [start] to [end]: the same rows, read through its own calls. */
private fun lexed(text: CharSequence, start: Int = 0, end: Int = text.length): List<List<Any>> {
    val lexer = DotLexer()
    lexer.start(text, start, end, 0)
    val rows = mutableListOf<List<Any>>()
    while (true) {
        val kind = DotTokenTypes.kindOf(lexer.tokenType) ?: break
        rows += listOf(kind.typeName, lexer.tokenStart, lexer.tokenEnd)
        lexer.advance()
    }
    return rows
}

class DotLexerTest {
    private val cases = SharedFixtures.cases("tokens")

    @Test
    fun `reads the shared token cases, of which there are at least 15`() {
        assertTrue("${cases.size} cases", cases.size >= 15)
    }

    @Test
    fun `gives every shared case the type, start and end the TypeScript lexer gives`() {
        for (case in cases) {
            assertEquals(case.name, expectedRows(case), DotScanner(case.text).tokens().asRows())
            assertEquals(case.name, expectedRows(case), lexed(case.text))
        }
    }

    @Test
    fun `gives the same tokens when it starts at any token of a shared case`() {
        for (case in cases) {
            val all = expectedRows(case)
            all.forEachIndexed { index, row ->
                assertEquals("${case.name} from token $index", all.drop(index), lexed(case.text, row[1] as Int))
            }
        }
    }

    @Test
    fun `covers a thousand random texts without a gap`() {
        val random = Random(RANDOM_SEED)
        repeat(RANDOM_TEXTS) {
            val text = (0 until random.nextInt(LONGEST_RANDOM_TEXT)).joinToString("") { PIECES[random.nextInt(PIECES.size)] }
            val tokens = DotScanner(text).tokens()
            assertEquals(text, 0, tokens.firstOrNull()?.start ?: 0)
            assertEquals(text, text.length, tokens.lastOrNull()?.end ?: 0)
            assertTrue(text, tokens.zipWithNext().all { (one, next) -> one.end == next.start })
            assertTrue(text, tokens.all { it.end > it.start })
            assertEquals(text, tokens.asRows(), lexed(text))
        }
    }

    @Test
    fun `reads nothing past the end it is given`() {
        val text = "a /* b */ \"c\" <d> // e\nf"
        for (end in 0..text.length) {
            val rows = lexed(text, 0, end)
            assertEquals("to $end", end, rows.lastOrNull()?.get(2) ?: 0)
            assertEquals("to $end", DotScanner(text.substring(0, end)).tokens().asRows(), rows)
        }
    }

    @Test
    fun `ends with no token, at the end of its text`() {
        val lexer = DotLexer()
        lexer.start("a b", 0, 3, 0)
        repeat(3) { lexer.advance() }
        assertNull(lexer.tokenType)
        assertEquals(listOf(3, 3, 3, 0), listOf(lexer.tokenStart, lexer.tokenEnd, lexer.bufferEnd, lexer.state))
        assertEquals("a b", lexer.bufferSequence)
    }

    @Test
    fun `reads keywords in any letter case, and only whole ASCII words`() {
        fun kinds(text: String) = DotScanner(text).tokens().map { it.kind }
        assertEquals(listOf(DotTokenKind.DIGRAPH), kinds("DiGraph"))
        assertEquals(listOf(DotTokenKind.IDENTIFIER), kinds("graphs"))
        assertEquals(listOf(DotTokenKind.IDENTIFIER), kinds("nodé"))
        assertEquals(listOf(DotTokenKind.IDENTIFIER), kinds("node1"))
        assertEquals(DotTokenKind.KEYWORDS.values.toList(), kinds("strict graph digraph subgraph node edge").filter { it != DotTokenKind.WHITESPACE })
    }
}

class DotTokenTypesTest {
    @Test
    fun `names the token kinds as the TypeScript lexer does, in its order`() {
        val names = "strict graph digraph subgraph node edge identifier numeral quotedString htmlString leftBrace rightBrace " +
            "leftBracket rightBracket equals semicolon comma colon plus directedEdge undirectedEdge lineComment blockComment " +
            "hashComment whitespace badCharacter"
        assertEquals(names.split(" "), DotTokenKind.entries.map { it.typeName })
    }

    @Test
    fun `has one element type per kind, the platform's own for white space and a bad character`() {
        assertSame(TokenType.WHITE_SPACE, DotTokenTypes.of(DotTokenKind.WHITESPACE))
        assertSame(TokenType.BAD_CHARACTER, DotTokenTypes.of(DotTokenKind.BAD_CHARACTER))
        for (kind in DotTokenKind.entries) {
            assertSame(DotTokenTypes.of(kind), DotTokenTypes.of(kind))
            assertEquals(kind, DotTokenTypes.kindOf(DotTokenTypes.of(kind)))
        }
        assertEquals(DotTokenKind.entries.size, DotTokenKind.entries.map(DotTokenTypes::of).toSet().size)
        val identifier = DotTokenTypes.of(DotTokenKind.IDENTIFIER) as DotTokenType
        assertEquals(listOf(DotTokenKind.IDENTIFIER, "identifier", DotLanguage), listOf(identifier.kind, identifier.toString(), identifier.language))
        assertNull(DotTokenTypes.kindOf(null))
    }

    @Test
    fun `groups comments, strings, keywords and white space`() {
        fun kinds(set: com.intellij.psi.tree.TokenSet) = set.types.map { DotTokenTypes.kindOf(it)!!.typeName }.toSet()
        assertEquals(setOf("lineComment", "blockComment", "hashComment"), kinds(DotTokenTypes.COMMENTS))
        assertEquals(setOf("quotedString", "htmlString"), kinds(DotTokenTypes.STRINGS))
        assertEquals(setOf("strict", "graph", "digraph", "subgraph", "node", "edge"), kinds(DotTokenTypes.KEYWORDS))
        assertEquals(setOf("whitespace"), kinds(DotTokenTypes.WHITE_SPACE))
    }

    @Test
    fun `is a language named DOT whose names keep their letter case`() {
        assertEquals(listOf("KnowvahDOT", "DOT", true), listOf(DotLanguage.id, DotLanguage.displayName, DotLanguage.isCaseSensitive))
    }
}

class SharedFixturesTest {
    @Test
    fun `finds the data of the language on the class path, where the jar has it`() {
        for (file in listOf("dot-table.json", "messages.json")) {
            assertNotNull(file, DotLanguage::class.java.getResource("/dot-language/$file"))
        }
    }

    @Test
    fun `reads a case with its caret, its expected value and its text after a rename`() {
        val renamed = SharedFixtures.cases("nodes").first { it.after != null }
        assertEquals(renamed.name, renamed.toString())
        assertNotNull(renamed.caret)
        assertTrue(SharedFixtures.CARET !in renamed.text)
        assertTrue(renamed.expected.isJsonObject)
        val plain = SharedFixtures.cases("tokens").first()
        assertEquals(listOf(null, null), listOf(plain.caret, plain.after))
    }

    @Test
    fun `says which kind it cannot find`() {
        val failure = runCatching { SharedFixtures.cases("no-such-kind") }.exceptionOrNull()
        assertTrue(failure?.message.orEmpty().startsWith("No fixture folder for kind \"no-such-kind\""))
    }
}
