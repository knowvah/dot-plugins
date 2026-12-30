package com.knowvah.dot.lang

import com.intellij.lang.ASTNode
import com.intellij.lang.PsiBuilderFactory
import com.intellij.openapi.util.text.StringUtil
import com.intellij.psi.PsiComment
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiErrorElement
import com.intellij.psi.TokenType
import com.intellij.psi.util.PsiTreeUtil
import com.intellij.testFramework.ParsingTestCase
import com.knowvah.dot.psi.DotNodeId
import java.util.Random

private const val RANDOM_TEXTS = 200
private const val RANDOM_SEED = 20_261_229L
private const val LONGEST_RANDOM_TEXT = 30
private val FIXTURE_KINDS = listOf("colors", "completion", "diagnostics", "hover", "nodes", "structure", "syntax", "tokens")

/** Pieces of DOT, whole and broken, that a seeded generator joins into texts. */
private val PIECES = listOf(
    "digraph", "graph", "strict", "subgraph", "node", "edge", "{", "}", "[", "]", "=", ";", ",", ":", "+", "->", "--",
    "a", "b1", "_c", "1.5", "-2", "\"s\"", "\"t\" + \"u\"", "<h>", "<b<i>>", "/* c */", "// l\n", "# h\n", "@", "-",
    "\"open", "<open", "/* open", " ", "\n", "\t",
)

/** Every node of the tree under [node], itself included, in the order of the text. */
private fun ASTNode.all(): List<ASTNode> = listOf(this) + getChildren(null).flatMap { it.all() }

private fun ASTNode.isError(): Boolean = elementType == TokenType.ERROR_ELEMENT

private fun ASTNode.isTrivia(): Boolean = elementType == TokenType.WHITE_SPACE || DotTokenTypes.COMMENTS.contains(elementType)

/** A token is a node without children that has text; an error for something missing has neither. */
private fun ASTNode.isToken(): Boolean = firstChildNode == null && textLength > 0

private fun ASTNode.kindName(): String = when {
    isError() -> "error"
    elementType == DotElementTypes.FILE -> "file"
    else -> elementType.toString()
}

/**
 * The tree without white space and comments, as the TypeScript tests write it: `kind(child child)`, a token as its
 * text. An error for something missing has no text and is left out, as the TypeScript tree has no node for it.
 */
private fun shape(node: ASTNode): String? = when {
    node.isTrivia() -> null
    node.isToken() -> node.text
    node.isError() && node.textLength == 0 -> null
    else -> "${node.kindName()}(${node.getChildren(null).mapNotNull(::shape).joinToString(" ")})"
}

class DotParserTest : ParsingTestCase("", "gv", DotParserDefinition()) {
    private val definition = DotParserDefinition()

    /** The base class asks for a folder of expected trees when it is made. These tests have none: they read the shared fixtures. */
    override fun getTestDataPath(): String = SharedFixtures.root.toString()

    /** The tree of the text as it is: no file, so no line end is changed on the way. */
    private fun tree(text: String): ASTNode {
        val builder = PsiBuilderFactory.getInstance().createBuilder(definition, definition.createLexer(null), text)
        return definition.createParser(null).parse(definition.fileNodeType, builder)
    }

    private fun errorStarts(text: String): List<Int> = tree(text).all().filter { it.isError() }.map { it.startOffset }

    private fun errors(text: String): List<Triple<Int, Int, String>> = createPsiFile("a", text).let { file ->
        PsiTreeUtil.findChildrenOfType(file, PsiErrorElement::class.java).map { Triple(it.textRange.startOffset, it.textRange.endOffset, it.errorDescription) }
    }

    private fun shapeOf(text: String): String? = shape(tree(text))

    /** The statements of the graph's body, each as its shape. */
    private fun statements(text: String): List<String> {
        val body = tree(text).all().first { it.elementType == DotElementTypes.BODY }
        return body.getChildren(null).filterNot { it.isToken() || it.isTrivia() }.mapNotNull(::shape)
    }

    private fun count(text: String, type: com.intellij.psi.tree.IElementType): Int = tree(text).all().count { it.elementType == type }

    private fun nested(depth: Int): String = "digraph ${"{ ".repeat(depth)}a -> b${" }".repeat(depth)}"

    // The shared fixtures

    fun testTheFirstErrorOfEverySharedSyntaxCaseStartsWhereTheTypeScriptParserPutsIt() {
        val cases = SharedFixtures.cases("syntax")
        assertTrue("${cases.size} cases", cases.size >= 15)
        val found = cases.associate { it.name to errorStarts(it.text).firstOrNull() }
        val expected = cases.associate { case -> case.name to case.expected.asJsonObject["firstError"].let { if (it.isJsonNull) null else it.asInt } }
        assertEquals(expected, found)
        assertTrue(expected.values.any { it == null } && expected.values.any { it != null })
    }

    fun testTheTreeOfEveryFixtureTextHoldsEveryTokenOfTheText() {
        for (case in FIXTURE_KINDS.flatMap { SharedFixtures.cases(it) }) {
            val root = tree(case.text)
            assertEquals(case.name, case.text, root.text)
            val tokens = root.all().filter { it.isToken() }.map { it.startOffset to it.startOffset + it.textLength }
            assertEquals(case.name, DotScanner(case.text).tokens().map { it.start to it.end }, tokens)
        }
    }

    fun testTheFileOfEveryFixtureTextHasItsTextAndParsesTheSameAgain() {
        for (case in FIXTURE_KINDS.flatMap { SharedFixtures.cases(it) }) {
            // A file in the IDE has `\n` line ends only, whatever is on disk.
            val file = parseFile(case.name, StringUtil.convertLineSeparators(case.text))
            assertTrue(case.name, file is DotFile)
        }
    }

    fun testTwoHundredRandomTextsParseAndTheTreeCoversTheText() {
        val random = Random(RANDOM_SEED)
        repeat(RANDOM_TEXTS) {
            val text = (0 until random.nextInt(LONGEST_RANDOM_TEXT)).joinToString(" ".repeat(random.nextInt(2))) { PIECES[random.nextInt(PIECES.size)] }
            val root = tree(text)
            assertEquals(text, root.text)
            assertEquals(text, text.length, root.textLength)
            assertEquals(text, DotScanner(text).tokens().size, root.all().count { it.isToken() })
        }
    }

    // The tree

    fun testANodeStartsAndEndsAtATokenThatIsNoWhiteSpaceOrComment() {
        val text = "/* a */ digraph /* b */ { // c\n  a -> b /* d */ ; }  // e\n"
        val nodes = tree(text).all()
        assertEquals("digraph /* b */ { // c\n  a -> b /* d */ ; }", nodes.first { it.elementType == DotElementTypes.GRAPH }.text)
        assertEquals(listOf("a -> b"), nodes.filter { it.elementType == DotElementTypes.EDGE_STATEMENT }.map { it.text })
    }

    fun testAnEmptyTextIsAnEmptyFile() {
        assertEquals("file()", shapeOf(""))
        assertEquals(emptyList<Int>(), errorStarts(" \n// nothing\n"))
    }

    fun testTheHeaderHasStrictTheKindAndTheName() {
        assertEquals("file(graph(strict digraph id(G) body({ })))", shapeOf("strict digraph G { }"))
        assertEquals("file(graph(graph body({ })))", shapeOf("graph { }"))
        assertEquals("file(graph(GRAPH id(\"a\" + \"b\") body({ })))", shapeOf("GRAPH \"a\" + \"b\" {}"))
    }

    fun testWhatFollowsTheClosingBraceIsNotParsedAndNotReported() {
        val text = "digraph { a } } [ digraph { -> } \"open"
        assertEquals("file(graph(digraph body({ nodeStatement(nodeId(id(a))) })) trailing(} [ digraph { -> } \"open))", shapeOf(text))
        assertEquals(emptyList<Int>(), errorStarts(text))
        assertEquals(emptyList<Int>(), errorStarts("digraph {} /* abc"))
    }

    fun testTextBeforeTheGraphIsOneErrorAndTheGraphIsRead() {
        val text = "foo bar digraph { a }"
        assertEquals("file(error(foo bar) graph(digraph body({ nodeStatement(nodeId(id(a))) })))", shapeOf(text))
        assertEquals(listOf(Triple(0, 7, "A DOT file starts with \"graph\" or \"digraph\".")), errors(text))
    }

    fun testASecondNameIsReportedOnceAndTheBodyIsRead() {
        val text = "digraph G H I { a }"
        assertEquals("file(graph(digraph id(G) error(H I) body({ nodeStatement(nodeId(id(a))) })))", shapeOf(text))
        assertEquals(listOf(Triple(10, 13, "Expected \"{\".")), errors(text))
        assertEquals(listOf(Triple(14, 14, "Expected \"{\".")), errors("strict graph G  "))
    }

    // Statements

    fun testNodeEdgeAttributeAndSubgraphStatements() {
        assertEquals(
            listOf(
                "nodeStatement(nodeId(id(a)))",
                "edgeStatement(nodeId(id(b)) -> nodeId(id(c)))",
                "attribute(id(d) = id(e))",
                "attributeStatement(node attributeList([ attribute(id(f) = id(g)) ]))",
                "subgraphStatement(subgraph(subgraph id(s) body({ nodeStatement(nodeId(id(h))) })))",
            ),
            statements("digraph { a; b -> c; d = e; node [f=g]; subgraph s { h } }"),
        )
        assertEquals(
            listOf("nodeStatement(nodeId(id(a)))", "edgeStatement(nodeId(id(b)) -> nodeId(id(c)))", "attribute(id(d) = id(e))", "nodeStatement(nodeId(id(f)))"),
            statements("digraph { a b -> c d = e f }"),
        )
    }

    fun testAChainOfEdgesWithListsOfNodesAndSubgraphsAsOperands() {
        assertEquals(
            listOf(
                "edgeStatement(nodeId(id(a)) , nodeId(id(b)) -> " +
                    "subgraph(body({ nodeStatement(nodeId(id(c))) nodeStatement(nodeId(id(d))) })) -> " +
                    "subgraph(subgraph id(s) body({ nodeStatement(nodeId(id(e))) })) " +
                    "attributeList([ attribute(id(x) = id(y)) ]) attributeList([ attribute(id(z) = id(w)) ]))",
            ),
            statements("digraph { a, b -> { c d } -> subgraph s { e } [x=y] [z=w] }"),
        )
    }

    fun testPortsJoinedStringsListsAndMacroNames() {
        assertEquals(
            listOf("edgeStatement(nodeId(id(a) : id(p) : id(n)) -> nodeId(id(b) : id(\"q\")))", "nodeStatement(nodeId(id(c) : id(d)))"),
            statements("digraph { a:p:n -> b:\"q\" c : d }"),
        )
        assertEquals(
            listOf("edgeStatement(nodeId(id(\"a\" + <b> + \"c\")) -> nodeId(id(d)))", "attribute(id(\"e\" + \"f\") = id(\"g\" + \"h\"))"),
            statements("digraph { \"a\" + <b> + \"c\" -> d; \"e\" + \"f\" = \"g\" + \"h\" }"),
        )
        assertEquals(
            listOf(
                "nodeStatement(nodeId(id(a)) attributeList([ attribute(id(b) = id(c)) attribute(id(d) = id(e)) ; " +
                    "attribute(id(f) = id(g)) , attribute(id(h) = id(i)) , ]) attributeList([ ]))",
            ),
            statements("digraph { a [b=c d=e; f=g, h=i,] [] }"),
        )
        assertEquals(listOf("attributeStatement(edge id(x) = attributeList([ attribute(id(a) = id(b)) ]))"), statements("digraph { edge x = [a=b] }"))
        assertEquals(
            listOf("subgraphStatement(subgraph(body({ nodeStatement(nodeId(id(a))) })) attributeList([ attribute(id(b) = id(c)) ]))"),
            statements("digraph { { a } [b=c] }"),
        )
    }

    // Recovery

    fun testAMissingOperandIsOneErrorAndTheNextEdgeIsStillRead() {
        val text = "digraph { a -> ; b -> c }"
        assertEquals(listOf(Triple(14, 14, "Expected a node or a subgraph after the edge operator.")), errors(text))
        assertEquals(listOf("edgeStatement(nodeId(id(a)) ->)", "edgeStatement(nodeId(id(b)) -> nodeId(id(c)))"), statements(text))
        assertEquals(listOf(14), errorStarts("digraph { a -> -> b }"))
        assertEquals(listOf("edgeStatement(nodeId(id(a)) -> -> nodeId(id(b)))"), statements("digraph { a -> -> b }"))
    }

    fun testTokensThatFitNowhereAreOneErrorUpToTheNextStatement() {
        val text = "digraph { a @ ] = b ; ; c }"
        assertEquals(
            listOf("nodeStatement(nodeId(id(a)))", "error(@ ] =)", "nodeStatement(nodeId(id(b)))", "error(;)", "nodeStatement(nodeId(id(c)))"),
            statements(text),
        )
        assertEquals(listOf(12 to 17, 22 to 23), errors(text).map { it.first to it.second })
    }

    fun testAnUnclosedListIsReportedOnceWhereItShouldHaveClosed() {
        val text = "digraph {\n  a [color=red\n  b -> c\n}"
        assertEquals(listOf(Triple(24, 24, "This \"[\" is never closed: expected \"]\".")), errors(text))
        assertEquals(
            listOf("nodeStatement(nodeId(id(a)) attributeList([ attribute(id(color) = id(red))))", "edgeStatement(nodeId(id(b)) -> nodeId(id(c)))"),
            statements(text),
        )
        for (next in listOf("}", "{ a }", "node [b=c]", "subgraph s {}", "-> d", "digraph", "strict")) {
            assertEquals(next, 13, errorStarts("digraph { a [ $next }").first())
        }
    }

    fun testAnAttributeWithoutAValueIsReportedAndTheListGoesOn() {
        val text = "digraph { a [b, c=, d=e] }"
        assertEquals(
            listOf("nodeStatement(nodeId(id(a)) attributeList([ attribute(id(b)) , attribute(id(c) =) , attribute(id(d) = id(e)) ]))"),
            statements(text),
        )
        assertEquals(listOf(Triple(14, 14, "Expected \"=\" and a value."), Triple(18, 18, "Expected a value after \"=\".")), errors(text))
        val junk = "digraph { a [ = : b=c , , d=e ] }"
        assertEquals(
            listOf("nodeStatement(nodeId(id(a)) attributeList([ error(= :) attribute(id(b) = id(c)) , error(,) attribute(id(d) = id(e)) ]))"),
            statements(junk),
        )
        assertEquals(listOf(14, 24), errorStarts(junk))
    }

    fun testWhatIsMissingInOnePlaceIsReportedOnce() {
        assertEquals(listOf(Triple(19, 19, "This \"{\" is never closed: expected \"}\".")), errors("digraph { a { b { c"))
        assertEquals(listOf(Triple(13, 13, "This \"[\" is never closed: expected \"]\".")), errors("digraph { a ["))
        assertEquals(listOf(Triple(6, 6, "Expected \"graph\" or \"digraph\" after \"strict\".")), errors("strict"))
    }

    fun testAStringOrCommentWithoutItsEndIsOneErrorToTheEndOfTheText() {
        val cases = listOf(
            Triple("digraph { a -> b [x=\"abc ] }", 20, "This string has no closing quote."),
            Triple("digraph { a = <b<c> }", 14, "This HTML-like string has no closing \">\"."),
            Triple("digraph { a /* b }", 12, "This comment has no closing \"*/\"."),
            Triple("digraph { a [b=c /* d ]}", 17, "This comment has no closing \"*/\"."),
            Triple("digraph { \"a\" + \"b", 16, "This string has no closing quote."),
            Triple("digraph /* a", 8, "This comment has no closing \"*/\"."),
        )
        for ((text, start, message) in cases) assertEquals(text, listOf(Triple(start, text.length, message)), errors(text))
    }

    fun testSomethingMissingIsReportedAfterTheLastTokenBeforeTheGap() {
        val cases = listOf(
            Triple("digraph { a: }", 12, "Expected a port or a compass point after \":\"."),
            Triple("digraph { a:b: }", 14, "Expected a port or a compass point after \":\"."),
            Triple("digraph { a, }", 12, "Expected a node after \",\"."),
            Triple("digraph { \"a\" + }", 15, "Expected a string after \"+\"."),
            Triple("digraph { a = }", 13, "Expected a value after \"=\"."),
            Triple("digraph { node }", 14, "Expected \"[\" and a list of attributes."),
            Triple("digraph { subgraph s }", 20, "Expected \"{\"."),
            Triple("strict x", 6, "Expected \"graph\" or \"digraph\" after \"strict\"."),
        )
        for ((text, start, message) in cases) assertEquals(text, Triple(start, start, message), errors(text).first())
    }

    fun testErrorsComeInTheOrderOfTheText() {
        val starts = errorStarts("x digraph y { a -> ; ] b [ = } \"c")
        assertEquals(starts.sorted(), starts)
        assertTrue("$starts", starts.size > 3)
    }

    // Deep nesting

    fun testBodiesInsideEachOtherAreParsedUpToTheLimitAndKeptUnparsedBeyondIt() {
        val atLimit = nested(MAX_NESTING)
        assertEquals(emptyList<Int>(), errorStarts(atLimit))
        assertEquals(MAX_NESTING, count(atLimit, DotElementTypes.BODY))
        assertEquals(1, count(atLimit, DotElementTypes.EDGE_STATEMENT))
        val deeper = nested(MAX_NESTING + 3)
        assertEquals(emptyList<Int>(), errorStarts(deeper))
        assertEquals(MAX_NESTING + 1, count(deeper, DotElementTypes.BODY))
        assertEquals(0, count(deeper, DotElementTypes.EDGE_STATEMENT))
        assertEquals(deeper, tree(deeper).text)
        assertEquals(1, errorStarts("digraph ${"{ ".repeat(MAX_NESTING + 2)}a").size)
    }

    fun testTenThousandOpeningBracesOperatorsOrJoinedStringsDoNotFail() {
        assertEquals(1, errorStarts("digraph ${"{".repeat(10_000)}").size)
        assertEquals(emptyList<Int>(), errorStarts("digraph { ${"a -> ".repeat(10_000)} b }"))
        assertEquals(emptyList<Int>(), errorStarts("digraph { a = ${"\"b\" + ".repeat(10_000)} \"c\" }"))
    }

    // The file and its elements

    fun testEveryKindOfNodeHasItsOwnElementClass() {
        val file = createPsiFile("a", "digraph G { a:p -> b [c=d]; e; node [f=g]; h = i; subgraph s { j } } k")
        val classes = PsiTreeUtil.collectElements(file) { it !is PsiErrorElement && it.firstChild != null }.map { it.javaClass.simpleName }.toSet()
        assertEquals(
            setOf(
                "DotFile", "DotGraph", "DotBody", "DotSubgraph", "DotAttributeStatement", "DotAttribute", "DotNodeStatement", "DotEdgeStatement",
                "DotSubgraphStatement", "DotAttributeList", "DotNodeId", "DotId", "DotTrailing",
            ),
            classes,
        )
        assertEquals(listOf(DotLanguage, "DOT file"), listOf(file.language, file.toString()))
        assertEquals(file.viewProvider.virtualFile.fileType, file.fileType)
        assertEquals(listOf("a:p", "b", "e", "j"), PsiTreeUtil.findChildrenOfType(file, DotNodeId::class.java).map(PsiElement::getText))
    }

    fun testAClosedCommentIsACommentAndOneWithoutItsEndIsATokenTheParserSees() {
        val closed = createPsiFile("a", "digraph { /* a */ b // c\n # d\n }")
        assertEquals(listOf("/* a */", "// c", "# d"), PsiTreeUtil.findChildrenOfType(closed, PsiComment::class.java).map(PsiElement::getText))
        val open = tree("digraph { /* a */ b /* c")
        assertEquals(listOf("/* c"), open.all().filter { it.elementType == DotElementTypes.UNCLOSED_COMMENT }.map { it.text })
        assertEquals(listOf("/* c"), open.all().filter { it.isError() }.map { it.text })
    }

    fun testTheParserDefinitionNamesTheTokensThePlatformTreatsApart() {
        assertSame(DotTokenTypes.COMMENTS, definition.commentTokens)
        assertSame(DotTokenTypes.STRINGS, definition.stringLiteralElements)
        assertTrue(definition.whitespaceTokens.contains(DotTokenTypes.of(DotTokenKind.WHITESPACE)))
        assertSame(DotLanguage, definition.fileNodeType.language)
    }

    fun testOnlyABlockCommentThatRunsToTheEndWithoutItsEndIsUnclosedForTheParser() {
        fun types(text: String, end: Int = text.length): List<String> {
            val lexer = definition.createLexer(null)
            lexer.start(text, 0, end, 0)
            return generateSequence { lexer.tokenType?.also { lexer.advance() } }.map { it.toString() }.toList()
        }
        assertEquals(listOf("blockComment", "WHITE_SPACE", "unclosedComment"), types("/* a */ /* b"))
        assertEquals(listOf("blockComment", "WHITE_SPACE", "blockComment"), types("/* a */ /* b */"))
        assertEquals(listOf("unclosedComment"), types("/*/"))
        assertEquals(listOf("unclosedComment"), types("/* a */", 5))
        assertEquals(listOf("lineComment"), types("// a"))
    }

    fun testAStringOrCommentIsUnterminatedWhenItsOwnEndIsMissing() {
        val quoted = DotTokenKind.QUOTED_STRING
        val unterminated = listOf("\"abc", "\"", "\"abc\\\"", "\"abc\\\\\\\"", "\"\\\"").map { quoted to it } + listOf(
            DotTokenKind.HTML_STRING to "<a<b>", DotTokenKind.HTML_STRING to "<", DotTokenKind.BLOCK_COMMENT to "/* a", DotTokenKind.BLOCK_COMMENT to "/*/",
        )
        val terminated = listOf("\"abc\"", "\"\"", "\"abc\\\\\"", "\"a\\\"b\"", "\"\\\\\"").map { quoted to it } + listOf(
            DotTokenKind.HTML_STRING to "<a<b>c>", DotTokenKind.HTML_STRING to "<>", DotTokenKind.BLOCK_COMMENT to "/**/",
            DotTokenKind.LINE_COMMENT to "// a", DotTokenKind.IDENTIFIER to "a",
        )
        assertEquals(emptyList<Pair<DotTokenKind, String>>(), unterminated.filterNot { (kind, text) -> isUnterminated(kind, text) })
        assertEquals(emptyList<Pair<DotTokenKind, String>>(), terminated.filter { (kind, text) -> isUnterminated(kind, text) })
    }
}
