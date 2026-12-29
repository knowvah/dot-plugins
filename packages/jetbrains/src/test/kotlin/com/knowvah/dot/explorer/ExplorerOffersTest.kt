package com.knowvah.dot.explorer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The cases of `packages/vscode/src/explorer-offer.test.ts`. */
class ExplorerOffersTest {
    private val offers = ExplorerOffers()
    private val large = LARGE_FILE_BYTES
    private val small = LARGE_FILE_BYTES - 1

    @Test
    fun `starts at 500 KB`() {
        assertEquals(500_000L, LARGE_FILE_BYTES)
    }

    @Test
    fun `offers a large file once, and each file separately`() {
        assertEquals(
            listOf(true, false, true),
            listOf(offers.forSize(FILE, large), offers.forSize(FILE, large), offers.forSize(OTHER, large)),
        )
    }

    @Test
    fun `does not offer a small file, but still offers it once after timeouts`() {
        assertFalse(offers.forSize(FILE, small))
        assertEquals(listOf(true, false), listOf(offers.forTimeout(FILE), offers.forTimeout(FILE)))
    }

    @Test
    fun `offers a file that grows past the limit`() {
        assertEquals(listOf(false, true), listOf(offers.forSize(FILE, small), offers.forSize(FILE, large)))
    }

    @Test
    fun `makes one offer in all when a large file then times out`() {
        assertEquals(listOf(true, false), listOf(offers.forSize(FILE, large), offers.forTimeout(FILE)))
    }

    @Test
    fun `makes one offer in all when a file times out and is then large`() {
        assertEquals(listOf(true, false), listOf(offers.forTimeout(FILE), offers.forSize(FILE, large)))
    }

    @Test
    fun `never offers a file that was already opened in the explorer`() {
        offers.opened(FILE)

        assertEquals(listOf(false, false), listOf(offers.forSize(FILE, large), offers.forTimeout(FILE)))
        assertTrue(offers.forTimeout(OTHER))
    }

    @Test
    fun `a file far past the limit is offered like one at it`() {
        assertTrue(offers.forSize(FILE, 3_000_000_000L))
    }

    private companion object {
        const val FILE = "file:///graphs/a.gv"
        const val OTHER = "file:///graphs/b.gv"
    }
}
