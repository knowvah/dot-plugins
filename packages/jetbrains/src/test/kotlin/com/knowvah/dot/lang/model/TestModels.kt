package com.knowvah.dot.lang.model

import com.intellij.lang.ASTNode
import com.intellij.lang.PsiBuilderFactory
import com.knowvah.dot.lang.DotParserDefinition

/** The tree of a text and its model, parsed without a file. Needs the application a `ParsingTestCase` sets up, and no more. */
fun parsedOf(text: String): Pair<ASTNode, DotModel> {
    val definition = DotParserDefinition()
    val builder = PsiBuilderFactory.getInstance().createBuilder(definition, definition.createLexer(null), text)
    val root = definition.createParser(null).parse(definition.fileNodeType, builder)
    return root to DotModel.read(root, text)
}

/** The model of a text, parsed without a file. */
fun modelOf(text: String): DotModel = parsedOf(text).second
