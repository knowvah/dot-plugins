// SPDX-License-Identifier: MIT
package com.knowvah.dot.settings

import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.components.PersistentStateComponent
import com.intellij.openapi.components.Service
import com.intellij.openapi.components.State
import com.intellij.openapi.components.Storage
import com.intellij.openapi.components.service
import com.intellij.util.messages.Topic
import com.knowvah.dot.engine.Engines

const val DEFAULT_TIMEOUT_SECONDS = 60.0
private const val MIN_TIMEOUT_SECONDS = 1.0
private const val MS_PER_SECOND = 1000

/** A stored engine name as the engine takes it: a known one, else `dot`. */
fun validEngine(stored: String): String = Engines.normalize(stored).takeIf(Engines::isBuiltin) ?: Engines.DEFAULT

/** Seconds as milliseconds, at least one second. A stored value that is no number counts as the default. */
fun timeoutMs(seconds: Double): Long {
    val usable = if (seconds.isNaN()) DEFAULT_TIMEOUT_SECONDS else seconds
    return (maxOf(MIN_TIMEOUT_SECONDS, usable) * MS_PER_SECOND).toLong()
}

/** What the user typed as a timeout: a plain number of seconds, 1 or more. Null if it is not. */
fun parseTimeoutSeconds(text: String): Double? =
    text.trim().toDoubleOrNull()?.takeIf { it.isFinite() && it >= MIN_TIMEOUT_SECONDS }

/** `60`, not `60.0`. */
fun formatSeconds(seconds: Double): String =
    if (seconds == Math.floor(seconds) && seconds.isFinite()) seconds.toLong().toString() else seconds.toString()

/** The three settings the settings page edits, checked. */
data class DotSettingsValues(val defaultEngine: String, val renderTimeoutSeconds: Double, val useCurrentColor: Boolean)

fun interface DotSettingsListener {
    fun settingsChanged()
}

/**
 * The plugin's settings, for the whole IDE: the VS Code extension's `dot.preview.*` settings, and where the user
 * put the explorer's controls. They are read at each use, so a change counts from the next render.
 */
@Service(Service.Level.APP)
@State(name = "DotSettings", storages = [Storage("dot.xml")])
class DotSettings : PersistentStateComponent<DotSettings.State> {
    /** The property names are the stored keys, a contract from 1.0.0. Do not rename them. */
    class State {
        @JvmField var defaultEngine: String = Engines.DEFAULT
        @JvmField var renderTimeoutSeconds: Double = DEFAULT_TIMEOUT_SECONDS
        @JvmField var useCurrentColor: Boolean = false
        @JvmField var explorerControlsCorner: String? = null
    }

    private var stored = State()

    override fun getState(): State = stored

    override fun loadState(state: State) {
        stored = state
    }

    fun defaultEngine(): String = validEngine(stored.defaultEngine)

    fun renderTimeoutMs(): Long = timeoutMs(stored.renderTimeoutSeconds)

    val useCurrentColor: Boolean get() = stored.useCurrentColor

    /** Where the user put the explorer's on-screen controls. Setting it does not fire [CHANGED]: nothing redraws. */
    var controlsCorner: String?
        get() = stored.explorerControlsCorner
        set(corner) {
            stored.explorerControlsCorner = corner
        }

    fun values(): DotSettingsValues =
        DotSettingsValues(defaultEngine(), renderTimeoutMs().toDouble() / MS_PER_SECOND, useCurrentColor)

    /** Stores the values and fires [CHANGED], unless nothing differs. */
    fun update(values: DotSettingsValues) {
        if (values == values()) return
        stored.defaultEngine = validEngine(values.defaultEngine)
        stored.renderTimeoutSeconds = values.renderTimeoutSeconds
        stored.useCurrentColor = values.useCurrentColor
        ApplicationManager.getApplication().messageBus.syncPublisher(CHANGED).settingsChanged()
    }

    companion object {
        /** Fired on the application's bus after [update] changed a setting. */
        @Topic.AppLevel
        @JvmField
        val CHANGED: Topic<DotSettingsListener> = Topic(DotSettingsListener::class.java, Topic.BroadcastDirection.NONE)

        fun getInstance(): DotSettings = service()
    }
}
