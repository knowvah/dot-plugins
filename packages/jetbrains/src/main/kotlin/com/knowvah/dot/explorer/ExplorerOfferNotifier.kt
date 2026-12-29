// SPDX-License-Identifier: MIT
/** What the explorer tells the user in the IDE's notifications: the two offers, and two things about a file. */
package com.knowvah.dot.explorer

import com.intellij.notification.Notification
import com.intellij.notification.NotificationAction
import com.intellij.notification.NotificationGroupManager
import com.intellij.notification.NotificationType
import com.intellij.openapi.fileEditor.FileEditorManagerEvent
import com.intellij.openapi.fileEditor.FileEditorManagerListener
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.knowvah.dot.lang.DotFiles
import com.knowvah.dot.preview.PreviewTimeoutListener

/** Declared in `plugin.xml`. */
const val NOTIFICATION_GROUP = "DOT"

// The wording of `packages/vscode/src/explorer-commands.ts` and `extension.ts`. Kept exactly.
const val OPEN_IN_EXPLORER = "Open in Explorer"
const val LARGE_FILE_OFFER = "This graph is large, so its preview may be slow. The explorer is made for large graphs."
const val TIMEOUT_OFFER =
    "The preview ran out of time. The explorer is made for large graphs, and gives their layout up to 2 hours."
const val OWN_POSITIONS =
    "This file has its own positions, so the explorer keeps them. The preview uses the engine you picked."

/** VS Code ends this sentence with its own reason; the IDE has one reason. */
const val COULD_NOT_OPEN = "The explorer could not open this file: it could not be read."

private fun notice(text: String, type: NotificationType = NotificationType.INFORMATION): Notification =
    NotificationGroupManager.getInstance().getNotificationGroup(NOTIFICATION_GROUP).createNotification(text, type)

/** A balloon with [text] and a button that opens the file's explorer. */
fun offerExplorer(project: Project, file: VirtualFile, text: String) {
    val open = NotificationAction.createSimpleExpiring(OPEN_IN_EXPLORER) { ExplorerService.getInstance(project).open(file) }
    notice(text).addAction(open).notify(project)
}

/** After a pick of engine in an explorer tab that changed nothing there. */
fun tellOwnPositions(project: Project) = notice(OWN_POSITIONS).notify(project)

fun tellCouldNotOpen(project: Project) = notice(COULD_NOT_OPEN, NotificationType.ERROR).notify(project)

/**
 * Offers the explorer where it would help: `offerForSize` and `previewTimedOut` of
 * `packages/vscode/src/explorer-commands.ts`. Whether a file is still owed an offer is `ExplorerOffers`' to say.
 *
 * `plugin.xml` names this class for both topics, so its fully qualified name is a contract.
 */
class ExplorerOfferNotifier(private val project: Project) : FileEditorManagerListener, PreviewTimeoutListener {
    override fun selectionChanged(event: FileEditorManagerEvent) = selected(event.newFile)

    /** [file] became the selected editor's file. A large DOT file gets the offer. */
    fun selected(file: VirtualFile?) {
        if (file == null || !file.isValid || file is ExplorerVirtualFile || !DotFiles.isDot(file)) return
        if (ExplorerOffers.getInstance().forSize(file.url, file.length)) offerExplorer(project, file, LARGE_FILE_OFFER)
    }

    override fun previewTimedOut(file: VirtualFile) {
        if (ExplorerOffers.getInstance().forTimeout(file.url)) offerExplorer(project, file, TIMEOUT_OFFER)
    }
}
