// SPDX-License-Identifier: MIT
package com.knowvah.dot.engine

import com.intellij.openapi.components.PersistentStateComponent
import com.intellij.openapi.components.Service
import com.intellij.openapi.components.State
import com.intellij.openapi.components.Storage
import com.intellij.openapi.components.StoragePathMacros
import com.intellij.openapi.components.service
import com.intellij.openapi.project.Project
import java.util.TreeMap

/**
 * The engine the user picked for a file, per project, kept in the project's workspace file (not shared with a
 * team). What VS Code keeps in its workspace state under `dot.engine:<uri>`.
 */
@Service(Service.Level.PROJECT)
@State(name = "DotEngineOverrides", storages = [Storage(StoragePathMacros.WORKSPACE_FILE)])
class EngineOverrides : PersistentStateComponent<EngineOverrides.State> {
    /** The stored shape is a contract from 1.0.0: `engines`, file URL to engine name. Do not rename it. */
    class State {
        @JvmField var engines: MutableMap<String, String> = TreeMap()
    }

    private var stored = State()

    override fun getState(): State = stored

    override fun loadState(state: State) {
        stored = state
    }

    /** The remembered engine. A stored value that is not a built-in engine counts as none. */
    fun get(fileUrl: String): String? = stored.engines[fileUrl]?.takeIf(Engines::isBuiltin)

    /** Remembers [engine] for the file, or forgets the file when it is null. */
    fun set(fileUrl: String, engine: String?) {
        if (engine == null) stored.engines.remove(fileUrl) else stored.engines[fileUrl] = engine
    }

    companion object {
        fun getInstance(project: Project): EngineOverrides = project.service()
    }
}
