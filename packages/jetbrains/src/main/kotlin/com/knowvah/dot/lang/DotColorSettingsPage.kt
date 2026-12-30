// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.openapi.editor.colors.TextAttributesKey
import com.intellij.openapi.fileTypes.SyntaxHighlighter
import com.intellij.openapi.options.colors.AttributesDescriptor
import com.intellij.openapi.options.colors.ColorDescriptor
import com.intellij.openapi.options.colors.ColorSettingsPage
import javax.swing.Icon

/** The tag in the demo text around what the lexer cannot show there: the text has to be free of bad characters. */
private const val BAD_CHARACTER_TAG = "bad"

private val DEMO_TEXT = """
    // A layout of three nodes. A character DOT has no use for, such as <$BAD_CHARACTER_TAG>@</$BAD_CHARACTER_TAG>, is marked.
    strict digraph Pipeline {
        rankdir = LR;
        node [shape=box, penwidth=1.5];

        source [label="Read\nthe file"];
        render [label=<<b>Render</b> the graph>];
        source -> render -> output:w [color="#336699"];

        /* Nodes in a cluster are drawn in a frame. */
        subgraph cluster_results {
            output; log
        }
    }
""".trimIndent()

/** Settings > Editor > Color Scheme > DOT: one entry for each key in [DotColors], and a text that shows them. */
class DotColorSettingsPage : ColorSettingsPage {
    private val descriptors = arrayOf(
        AttributesDescriptor("Keyword", DotColors.KEYWORD),
        AttributesDescriptor("Identifier", DotColors.IDENTIFIER),
        AttributesDescriptor("Number", DotColors.NUMBER),
        AttributesDescriptor("String", DotColors.STRING),
        AttributesDescriptor("HTML-like label", DotColors.HTML),
        AttributesDescriptor("Comment", DotColors.COMMENT),
        AttributesDescriptor("Operator", DotColors.OPERATOR),
        AttributesDescriptor("Braces", DotColors.BRACES),
        AttributesDescriptor("Brackets", DotColors.BRACKETS),
        AttributesDescriptor("Semicolon", DotColors.SEMICOLON),
        AttributesDescriptor("Comma", DotColors.COMMA),
        AttributesDescriptor("Bad character", DotColors.BAD_CHARACTER),
    )

    override fun getDisplayName(): String = "DOT"

    override fun getIcon(): Icon = DotFileType.icon

    override fun getHighlighter(): SyntaxHighlighter = DotSyntaxHighlighter()

    override fun getDemoText(): String = DEMO_TEXT

    override fun getAdditionalHighlightingTagToDescriptorMap(): Map<String, TextAttributesKey> =
        mapOf(BAD_CHARACTER_TAG to DotColors.BAD_CHARACTER)

    override fun getAttributeDescriptors(): Array<AttributesDescriptor> = descriptors

    override fun getColorDescriptors(): Array<ColorDescriptor> = ColorDescriptor.EMPTY_ARRAY
}
