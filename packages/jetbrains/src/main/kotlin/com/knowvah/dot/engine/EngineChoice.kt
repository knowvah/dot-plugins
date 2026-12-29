// SPDX-License-Identifier: MIT
package com.knowvah.dot.engine

import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.util.messages.Topic
import com.knowvah.dot.settings.DotSettings

/** What to remember after a pick: nothing when the pick is what the file would use with no memory. */
fun nextOverride(base: String, picked: String): String? = picked.takeUnless { it == base }

fun interface EngineChoiceListener {
    fun engineChanged(file: VirtualFile)
}

/**
 * Which engine lays a file out now, in the preview and in the explorer: the remembered one, else the file's
 * directive, else the setting. As `chosenEngine`, `selectEngine` and `clearOverride` in
 * `packages/vscode/src/preview-manager.ts`.
 */
object EngineChoice {
    /**
     * Fired on the project's bus after every pick and every clear, as VS Code redraws after each: also when the
     * engine that results is the one already in use.
     */
    @Topic.ProjectLevel
    @JvmField
    val CHANGED: Topic<EngineChoiceListener> = Topic(EngineChoiceListener::class.java, Topic.BroadcastDirection.NONE)

    fun remembered(project: Project, file: VirtualFile): String? = EngineOverrides.getInstance(project).get(file.url)

    fun chosen(project: Project, file: VirtualFile, text: CharSequence): String =
        resolveEngine(remembered(project, file), findEngineDirective(text)?.engine, DotSettings.getInstance().defaultEngine())

    /** The user picked [engine] for the file whose current text is [text]. */
    fun pick(project: Project, file: VirtualFile, text: CharSequence, engine: String) {
        val base = resolveEngine(null, findEngineDirective(text)?.engine, DotSettings.getInstance().defaultEngine())
        store(project, file, nextOverride(base, engine))
    }

    fun clear(project: Project, file: VirtualFile) = store(project, file, null)

    private fun store(project: Project, file: VirtualFile, engine: String?) {
        EngineOverrides.getInstance(project).set(file.url, engine)
        project.messageBus.syncPublisher(CHANGED).engineChanged(file)
    }
}
