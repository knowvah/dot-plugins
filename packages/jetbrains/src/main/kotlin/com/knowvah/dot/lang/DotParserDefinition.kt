// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.lang.ASTNode
import com.intellij.lang.ParserDefinition
import com.intellij.lang.PsiParser
import com.intellij.lexer.DelegateLexer
import com.intellij.lexer.Lexer
import com.intellij.openapi.project.Project
import com.intellij.psi.FileViewProvider
import com.intellij.psi.PsiElement
import com.intellij.psi.PsiFile
import com.intellij.psi.tree.IElementType
import com.intellij.psi.tree.IFileElementType
import com.intellij.psi.tree.TokenSet

/**
 * The lexer the parser reads from: [DotLexer], but a block comment without its end is no comment. The platform's
 * builder hides comments from a parser, and this one must be seen to be reported where it stands.
 */
class DotParsingLexer : DelegateLexer(DotLexer()) {
    private val blockComment = DotTokenTypes.of(DotTokenKind.BLOCK_COMMENT)

    override fun getTokenType(): IElementType? {
        val type = super.getTokenType()
        val unclosed = type == blockComment && tokenEnd == bufferEnd && isUnterminated(DotTokenKind.BLOCK_COMMENT, tokenSequence)
        return if (unclosed) DotElementTypes.UNCLOSED_COMMENT else type
    }
}

/** How the platform builds the tree of a DOT file. */
class DotParserDefinition : ParserDefinition {
    override fun createLexer(project: Project?): Lexer = DotParsingLexer()

    override fun createParser(project: Project?): PsiParser = DotParser()

    override fun getFileNodeType(): IFileElementType = DotElementTypes.FILE

    override fun getCommentTokens(): TokenSet = DotTokenTypes.COMMENTS

    override fun getStringLiteralElements(): TokenSet = DotTokenTypes.STRINGS

    override fun createElement(node: ASTNode): PsiElement = DotElementTypes.createElement(node)

    override fun createFile(viewProvider: FileViewProvider): PsiFile = DotFile(viewProvider)
}
