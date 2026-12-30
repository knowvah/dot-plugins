package com.knowvah.dot.smoke

import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorManager
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.knowvah.dot.explorer.ExplorerEditor
import com.knowvah.dot.explorer.ExplorerService
import com.knowvah.dot.preview.DotPreviewEditor

/** Opens a file, and answers with what to ask until the check is decided. Runs on the UI thread, as does the answer. */
typealias Opening = (Project, VirtualFile) -> () -> Verdict?

class Check(val name: String, val file: String, val open: Opening)

/** Opens the file's tab and answers with its editors. As the plugin opens a tab: see `ExplorerService.open`. */
fun openEditors(project: Project, file: VirtualFile): List<FileEditor> {
    OpenFileDescriptor(project, file).navigate(true)
    return FileEditorManager.getInstance(project).getEditors(file).toList()
}

private fun splitEditor(project: Project, file: VirtualFile): TextEditorWithPreview? =
    openEditors(project, file).filterIsInstance<TextEditorWithPreview>().firstOrNull()

private fun preview(expectOk: Boolean): Opening = { project, file ->
    val preview = splitEditor(project, file)?.previewEditor as? DotPreviewEditor
    if (preview == null) ({ Verdict(false, "no preview opened") }) else ({ judgePreview(expectOk, preview.report) })
}

private fun markdown(): Opening = { project, file ->
    val split = splitEditor(project, file)
    split?.setLayout(TextEditorWithPreview.Layout.SHOW_EDITOR_AND_PREVIEW)
    if (split == null) ({ Verdict(false, "no Markdown preview opened") }) else ({ judgeDiagrams(DiagramCount.last) })
}

private fun explorerTab(project: Project, file: VirtualFile): ExplorerEditor? {
    val service = ExplorerService.getInstance(project)
    service.open(file)
    return service.editorFor(file)
}

private fun explorer(expected: ExplorerExpectation): Opening = { project, file ->
    val editor = explorerTab(project, file)
    if (editor == null) ({ Verdict(false, "no explorer tab opened") }) else ({ judgeExplorer(expected, editor.report) })
}

private fun laidOut(nodes: Int, edges: Int, engine: String) = ExplorerExpectation(nodes, edges, layout = "done", engine = engine)

/**
 * First view: from the request to open the file until the page says it is drawn, which is more than the page's own
 * open (the tab, the page's load and the reading of the file are in it). Then the pan, measured by the page.
 */
private class Speed(private val target: SpeedTarget, private val editor: ExplorerEditor, private val startedAt: Long) {
    private var firstViewMs = 0L
    private var probe: PanProbe? = null

    fun ask(): Verdict? {
        val report = editor.report
        val ready = isReady(report) ?: return null
        if (!ready) return Verdict(false, describe(report))
        if (probe == null) {
            firstViewMs = (System.nanoTime() - startedAt) / 1_000_000
            probe = PanProbe.start(editor.component) ?: return Verdict(false, "the tab holds no browser")
        }
        return probe?.pan?.let { judgeSpeed(target, firstViewMs, it) }
    }
}

private fun speed(target: SpeedTarget): Opening = { project, file ->
    val startedAt = System.nanoTime()
    val editor = explorerTab(project, file)
    if (editor == null) ({ Verdict(false, "no explorer tab opened") }) else Speed(target, editor, startedAt)::ask
}

// The counts are those of the fixtures: src/test/resources/fixtures in the main project, and fixtures here.
val FIXTURE_CHECKS = listOf(
    Check("preview of small.dot", "small.dot", preview(expectOk = true)),
    Check("preview of broken.dot", "broken.dot", preview(expectOk = false)),
    Check("Markdown preview of doc.md", "doc.md", markdown()),
    Check("explorer of positioned.gv", "positioned.gv", explorer(ExplorerExpectation(nodes = 5, edges = 5))),
    Check("explorer of small.dot", "small.dot", explorer(laidOut(nodes = 5, edges = 4, engine = "dot"))),
    Check("explorer of engine.dot with neato", "engine.dot", explorer(laidOut(nodes = 4, edges = 4, engine = "neato"))),
)

// The two real graphs and their targets: docs/dot-explorer/design.md, "Targets". They are read where they lie, in
// the folder DOT_EXPLORER_GRAPHS_DIR names, and nothing of them is kept: a result holds numbers only.
val SPEED_CHECKS = listOf(
    Check("speed of 4elt.gv", "4elt.gv", speed(SpeedTarget(firstViewMs = 2_000, fps = 60))),
    Check("speed of world.gv", "world.gv", speed(SpeedTarget(firstViewMs = 8_000, fps = 30))),
)
