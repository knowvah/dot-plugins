package com.knowvah.dot.smoke

import com.intellij.codeInsight.completion.CodeCompletionHandlerBase
import com.intellij.codeInsight.completion.CompletionType
import com.intellij.codeInsight.daemon.impl.DaemonCodeAnalyzerEx
import com.intellij.codeInsight.lookup.LookupManager
import com.intellij.lang.annotation.HighlightSeverity
import com.intellij.openapi.editor.Editor
import com.intellij.openapi.editor.ex.EditorEx
import com.intellij.openapi.fileEditor.FileEditorManager
import com.intellij.openapi.fileEditor.TextEditor
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.psi.PsiDocumentManager
import com.intellij.psi.PsiManager
import com.knowvah.dot.lang.DotColors
import com.knowvah.dot.lang.DotLanguage
import com.knowvah.dot.lang.DotTokenTypes
import java.util.concurrent.TimeUnit

// The language features in the IDE itself: the file is of the language and coloured, a check marks an error, and
// completion offers a value. Each looks at what the IDE shows for a fixture and is asked again until it passes.

/** What the IDE says of a file: the id of its language, and the colour key of its first keyword. */
data class LanguageSeen(val language: String?, val keywordColour: String?)

/** How long a check is asked before what it sees counts as the answer. Less than the limit of a check in `SmokeRun`. */
private val PATIENCE_NANOS = TimeUnit.SECONDS.toNanos(15)

private val REQUEST_AGAIN_NANOS = TimeUnit.SECONDS.toNanos(1)

private const val WRONG_OPERATOR = "--"
private const val SHAPE_VALUE = "shape="
private const val A_SHAPE = "box"
private const val NO_EDITOR = "no editor opened"

/** A passing verdict at once; a failing one only when [waited], since the IDE colours, checks and suggests in its own time. */
private fun decided(ok: Boolean, waited: Boolean, detail: String): Verdict? = if (ok || waited) Verdict(ok, detail) else null

fun judgeLanguage(expected: LanguageSeen, seen: LanguageSeen, waited: Boolean): Verdict? {
    val language = if (seen.language == null) "no language" else "language ${seen.language}"
    val colour = if (seen.keywordColour == expected.keywordColour) "first keyword ${seen.keywordColour}" else "first keyword without a colour"
    return decided(seen == expected, waited, "$language, $colour")
}

/** [errors] are the ranges the IDE marks as errors; one of them must be [expected], the range of the operator. */
fun judgeErrors(expected: Pair<Int, Int>, errors: List<Pair<Int, Int>>, waited: Boolean): Verdict? {
    val found = expected in errors
    val count = if (errors.size == 1) "1 error" else "${errors.size} errors"
    return decided(found, waited, "$count, ${if (found) "one" else "none"} at ${expected.first}-${expected.second}")
}

fun judgeCompletion(wanted: String, labels: List<String>, waited: Boolean): Verdict? {
    val found = wanted in labels
    return decided(found, waited, "${labels.size} suggestions, $wanted ${if (found) "among them" else "not among them"}")
}

private fun textEditor(project: Project, file: VirtualFile): Editor? =
    FileEditorManager.getInstance(project).openFile(file, true).filterIsInstance<TextEditor>().firstOrNull()?.editor

/** Opens the file in a text editor and asks [look] until it is decided, telling it when the patience is over. */
private fun inEditor(look: (Project, VirtualFile, Editor, waited: Boolean) -> Verdict?): Opening = { project, file ->
    val editor = textEditor(project, file)
    val started = System.nanoTime()
    if (editor == null) ({ Verdict(false, NO_EDITOR) }) else ({ look(project, file, editor, System.nanoTime() - started > PATIENCE_NANOS) })
}

/** The colour key the editor draws the first keyword of the file with. */
private fun firstKeywordColour(editor: Editor): String? {
    val tokens = (editor as EditorEx).highlighter.createIterator(0)
    while (!tokens.atEnd()) {
        if (tokens.tokenType in DotTokenTypes.KEYWORDS) return tokens.textAttributesKeys.firstOrNull()?.externalName
        tokens.advance()
    }
    return null
}

private val language: Opening = inEditor { project, file, editor, waited ->
    val seen = LanguageSeen(PsiManager.getInstance(project).findFile(file)?.language?.id, firstKeywordColour(editor))
    judgeLanguage(LanguageSeen(DotLanguage.id, DotColors.KEYWORD.externalName), seen, waited)
}

private val wrongOperator: Opening = inEditor { project, _, editor, waited ->
    val document = editor.document
    val start = document.charsSequence.indexOf(WRONG_OPERATOR)
    val errors = mutableListOf<Pair<Int, Int>>()
    DaemonCodeAnalyzerEx.processHighlights(document, project, HighlightSeverity.ERROR, 0, document.textLength) { info ->
        errors += info.startOffset to info.endOffset
        true
    }
    judgeErrors(start to start + WRONG_OPERATOR.length, errors, waited)
}

/**
 * Asks for completion after `shape=` and reads the list the IDE opens. When the IDE tells of the newly selected
 * tab, which is after the file was opened, it closes every list (seen in 2026.3: `HintManagerImpl` on
 * `selectionChanged`). So a list that is gone is asked for again, as a user would, a second apart.
 */
private class Completion(private val project: Project, private val editor: Editor) {
    private val started = System.nanoTime()
    private var askedAt: Long? = null

    fun ask(): Verdict? {
        val list = LookupManager.getActiveLookup(editor)
        if (list == null) request()
        val labels = list?.items.orEmpty().map { it.lookupString }
        val verdict = judgeCompletion(A_SHAPE, labels, System.nanoTime() - started > PATIENCE_NANOS)
        // The list is the run's own: it is closed with the check.
        if (verdict != null) LookupManager.hideActiveLookup(project)
        return verdict
    }

    private fun request() {
        val now = System.nanoTime()
        if (askedAt?.let { now - it < REQUEST_AGAIN_NANOS } == true) return
        askedAt = now
        editor.caretModel.moveToOffset(editor.document.charsSequence.indexOf(SHAPE_VALUE) + SHAPE_VALUE.length)
        PsiDocumentManager.getInstance(project).commitDocument(editor.document)
        CodeCompletionHandlerBase(CompletionType.BASIC).invokeCompletion(project, editor)
    }
}

private val completion: Opening = { project, file ->
    val editor = textEditor(project, file)
    if (editor == null) ({ Verdict(false, NO_EDITOR) }) else Completion(project, editor)::ask
}

// The first fixture is one of the main project's tests; the other two are in the fixtures folder here.
val LANGUAGE_CHECKS = listOf(
    Check("language of positioned.gv", "positioned.gv", language),
    Check("error at the operator of operator.dot", "operator.dot", wrongOperator),
    Check("completion in shape.dot", "shape.dot", completion),
)
