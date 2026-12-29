package com.knowvah.dot.explorer

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class FileVersionsTest {
    private val versions = FileVersions()

    private fun at(version: String?) = versions.answer(if (version == null) emptyMap() else mapOf("v" to version))

    @Test
    fun `numbers what it keeps from 1`() {
        assertEquals(1, versions.keep(byteArrayOf(1)))
        assertEquals(2, versions.keep(byteArrayOf(2)))
    }

    @Test
    fun `answers the newest version with its bytes, as bytes and nothing more specific`() {
        val version = versions.keep(byteArrayOf(7, 8, 9))

        val answer = at("$version")!!

        assertArrayEquals(byteArrayOf(7, 8, 9), answer.bytes)
        assertEquals("application/octet-stream", answer.contentType)
    }

    @Test
    fun `keeps the newest version only`() {
        versions.keep(byteArrayOf(1))
        versions.keep(byteArrayOf(2))

        assertNull(at("1"))
        assertArrayEquals(byteArrayOf(2), at("2")!!.bytes)
    }

    @Test
    fun `has nothing before anything is kept, or for a version that is none`() {
        assertNull(at("0"))
        assertNull(at("1"))
        versions.keep(byteArrayOf(1))

        for (version in listOf(null, "", "0", "2", "-1", "1.0", " 1", "one", "1&v=2")) assertNull(version, at(version))
    }

    @Test
    fun `lets the bytes go when the tab closes`() {
        val version = versions.keep(ByteArray(10))

        versions.release()

        assertNull(at("$version"))
    }
}
