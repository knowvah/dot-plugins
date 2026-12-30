// SPDX-License-Identifier: MIT
/** Reads a file for the explorer: its bytes, and the engine that goes with them. */
package com.knowvah.dot.explorer

import com.intellij.openapi.application.ReadAction
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.util.ThrowableComputable
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.openapi.vfs.isTooLarge
import com.knowvah.dot.engine.EngineChoice
import java.io.IOException

/** How much of a file read from disk is looked at for an `// engine:` line. The line stands before the graph. */
private const val HEAD_BYTES = 65_536

/** A file's bytes, and the start of its text, where an engine directive would be. */
class FileBytes(val bytes: ByteArray, val head: CharSequence)

/** The IDE's own answer: over its limit it loads only the start of a file as a document. */
fun beyondDocument(file: VirtualFile): Boolean = file.isTooLarge()

/** The text as the user sees it, unsaved edits included. Null when the IDE holds no whole document of the file. */
private fun documentText(file: VirtualFile, tooLarge: (VirtualFile) -> Boolean): CharSequence? =
    ReadAction.computeBlocking(
        ThrowableComputable<CharSequence?, RuntimeException> {
            if (tooLarge(file)) null else FileDocumentManager.getInstance().getDocument(file)?.immutableCharSequence
        },
    )

/**
 * The file's bytes: its document's text as UTF-8, or, for a file the IDE does not load whole, what is on disk.
 * Null if the file is gone or cannot be read. May take long for a large file: call it off the UI thread.
 */
fun readFile(file: VirtualFile, tooLarge: (VirtualFile) -> Boolean = ::beyondDocument): FileBytes? {
    if (!file.isValid) return null
    val text = documentText(file, tooLarge)
    if (text != null) return FileBytes(text.toString().toByteArray(Charsets.UTF_8), text)
    return try {
        // Not `contentsToByteArray`: the IDE refuses that for the very files that end up here.
        val bytes = file.inputStream.use { it.readAllBytes() }
        FileBytes(bytes, String(bytes, 0, minOf(bytes.size, HEAD_BYTES), Charsets.UTF_8))
    } catch (_: IOException) {
        null
    }
}

/** The engine is the one chosen now, not when the read began. On the UI thread, where a pick is made. */
fun withEngine(project: Project, file: VirtualFile, read: FileBytes): Loaded =
    Loaded(read.bytes, EngineChoice.chosen(project, file, read.head))

/** Both steps at once, for a caller that is on the UI thread and knows the file is small. */
fun loadFile(project: Project, file: VirtualFile, tooLarge: (VirtualFile) -> Boolean = ::beyondDocument): Loaded? =
    readFile(file, tooLarge)?.let { withEngine(project, file, it) }
