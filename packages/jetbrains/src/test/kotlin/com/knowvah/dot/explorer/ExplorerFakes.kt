package com.knowvah.dot.explorer

import com.google.gson.JsonObject
import com.google.gson.JsonParser
import com.intellij.notification.Notification
import com.intellij.notification.Notifications
import com.intellij.openapi.Disposable
import com.intellij.openapi.project.Project
import com.knowvah.dot.preview.ThemeColors
import com.knowvah.dot.web.PageHandle
import java.awt.Color

internal fun message(json: String): JsonObject = JsonParser.parseString(json).asJsonObject

/** Every notification the project shows from now on, in order. */
internal fun notificationsOf(project: Project, parent: Disposable): List<Notification> {
    val seen = mutableListOf<Notification>()
    project.messageBus.connect(parent).subscribe(
        Notifications.TOPIC,
        object : Notifications {
            override fun notify(notification: Notification) {
                seen += notification
            }
        },
    )
    return seen
}

internal const val OUT_OF_MEMORY_NEATO =
    "The neato layout ran out of memory. Another engine may manage it: use Select Layout Engine."

internal val DARK = ThemeColors(Color(0xbb, 0xbb, 0xbb), Color(0x2b, 0x2b, 0x2b), Color.RED, Color.PINK, Color.RED, "Mono")
internal val LIGHT = DARK.copy(foreground = Color.BLACK, background = Color.WHITE)

internal class FakePage : PageHandle {
    val sent = mutableListOf<JsonObject>()
    var reloads = 0

    override fun send(message: JsonObject) {
        sent += message
    }

    override fun reload() {
        reloads++
    }

    fun ofType(type: String) = sent.filter { it.get("type").asString == type }
}

/** Stands in for the IDE: the file is read when the test says so. */
internal class FakeHost : ExplorerHost {
    override val name = "a.gv"
    val reads = mutableListOf<(Loaded?) -> Unit>()
    val lines = mutableListOf<LogLine>()
    val titles = mutableListOf<String>()
    val keptCorners = mutableListOf<String>()
    var clock = 1000.0
    var colors = DARK
    var storedCorner: String? = null
    var couldNotOpen = 0

    override fun read(use: (Loaded?) -> Unit) {
        reads += use
    }

    override fun log(line: LogLine) {
        lines += line
    }

    override fun now() = clock

    override fun theme() = colors

    override fun corner() = storedCorner

    override fun keepCorner(corner: String) {
        keptCorners += corner
        storedCorner = corner
    }

    override fun title(text: String) {
        titles += text
    }

    override fun couldNotOpen() {
        couldNotOpen++
    }

    /** The newest read ends with this text. */
    fun finishRead(text: String = "digraph { a -> b }", engine: String = "dot") = reads.last()(Loaded(text.toByteArray(), engine))
}
