package com.knowvah.dot.lang

import org.jetbrains.plugins.textmate.api.TextMateBundleProvider.PluginBundle
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DotTextMateBundleProviderTest {
    @get:Rule
    val folder = TemporaryFolder()

    @Test
    fun `gives the bundle that is beside the plugin's jar`() {
        val bundle = folder.newFolder("bundles", "dot").toPath()

        val bundles = DotTextMateBundleProvider { folder.root.toPath() }.getBundles()

        assertEquals(listOf(PluginBundle("DOT", bundle)), bundles)
    }

    @Test
    fun `gives no bundle when the plugin's folder has none`() {
        assertEquals(emptyList<PluginBundle>(), DotTextMateBundleProvider { folder.root.toPath() }.getBundles())
    }

    @Test
    fun `gives no bundle when the bundle is a file, not a folder`() {
        folder.newFolder("bundles")
        folder.newFile("bundles/dot")

        assertEquals(emptyList<PluginBundle>(), DotTextMateBundleProvider { folder.root.toPath() }.getBundles())
    }

    @Test
    fun `gives no bundle when the plugin cannot be found`() {
        assertEquals(emptyList<PluginBundle>(), DotTextMateBundleProvider { null }.getBundles())
    }
}
