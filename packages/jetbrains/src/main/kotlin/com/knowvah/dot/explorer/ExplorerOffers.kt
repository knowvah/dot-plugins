// SPDX-License-Identifier: MIT
package com.knowvah.dot.explorer

import com.intellij.openapi.components.Service
import com.intellij.openapi.components.service

/**
 * From this size on a file's preview may be slow: it opens with the editor only, and the explorer is offered.
 * A starting guess: a node count would be better, but needs a parse. As in
 * `packages/vscode/src/explorer-offer.ts`.
 */
const val LARGE_FILE_BYTES = 500_000L

/**
 * Decides when to offer the explorer: `createExplorerOffers` of the VS Code extension. Each method answers "offer
 * now?". A file, named by its URL, gets one offer for as long as this object lives, whatever the reason.
 *
 * Asked from more than one thread (an editor opening, a preview timing out), so every method takes the lock.
 *
 * The IDE keeps one for as long as it runs, as VS Code keeps one for a session; a test makes its own.
 */
@Service(Service.Level.APP)
class ExplorerOffers {
    private val settled = HashSet<String>()

    @Synchronized
    fun forSize(file: String, byteLength: Long): Boolean = byteLength >= LARGE_FILE_BYTES && settled.add(file)

    @Synchronized
    fun forTimeout(file: String): Boolean = settled.add(file)

    /** The user found the explorer without an offer, so this file needs none. */
    @Synchronized
    fun opened(file: String) {
        settled.add(file)
    }

    companion object {
        fun getInstance(): ExplorerOffers = service()
    }
}
