// SPDX-License-Identifier: MIT
package com.knowvah.dot

import com.intellij.openapi.diagnostic.Logger

/** What the whole plugin shares: its id, and its one category in the IDE's log. */
object DotPlugin {
    /** IRREVERSIBLE: fixed at the first upload to the Marketplace. Also in `plugin.xml`. */
    const val ID = "com.knowvah.dot"

    /** Plain one-line messages, as the VS Code extension's output channel. Never file contents. */
    val LOG: Logger = Logger.getInstance("#$ID")
}
