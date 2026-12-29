// SPDX-License-Identifier: MIT
package com.knowvah.dot.lang

import com.intellij.openapi.application.PathManager
import com.knowvah.dot.DotPlugin
import org.jetbrains.plugins.textmate.api.TextMateBundleProvider
import org.jetbrains.plugins.textmate.api.TextMateBundleProvider.PluginBundle
import java.nio.file.Files
import java.nio.file.Path
import java.util.concurrent.atomic.AtomicBoolean

private const val BUNDLE_NAME = "DOT"
private const val BUNDLE_FOLDER = "bundles/dot"

private const val JAR_FOLDER = "lib"

/** An installed plugin is a folder with its jars in `lib`: the folder of the plugin whose jar is [jar]. */
fun pluginFolderOf(jar: Path?): Path? = jar?.parent?.takeIf { it.fileName?.toString() == JAR_FOLDER }?.parent

// Found from this class's own jar. The IDE's list of plugins would say it too, but asking it is internal API.
private fun installedPluginFolder(): Path? = pluginFolderOf(PathManager.getJarForClass(DotTextMateBundleProvider::class.java))

/**
 * Gives the IDE's TextMate support the DOT grammar: the VS Code extension's own grammar and language
 * configuration, so the colours, the comment toggle and the bracket pairs are the same.
 *
 * The IDE takes a real folder, so the bundle is shipped beside the plugin's jar, not inside it. Registered in
 * `dot-textmate.xml`, which is read only when the TextMate Bundles plugin is there.
 */
class DotTextMateBundleProvider(private val pluginFolder: () -> Path? = ::installedPluginFolder) : TextMateBundleProvider {
    private val warned = AtomicBoolean()

    override fun getBundles(): List<PluginBundle> {
        val bundle = pluginFolder()?.resolve(BUNDLE_FOLDER)?.takeIf(Files::isDirectory)
        if (bundle != null) return listOf(PluginBundle(BUNDLE_NAME, bundle))
        if (warned.compareAndSet(false, true)) {
            DotPlugin.LOG.warn("The DOT grammar is not in the plugin's folder, so DOT files are not highlighted.")
        }
        return emptyList()
    }
}
