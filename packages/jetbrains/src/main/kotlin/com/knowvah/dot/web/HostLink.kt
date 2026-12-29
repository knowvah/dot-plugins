// SPDX-License-Identifier: MIT
/**
 * The link between Kotlin and a page: `plans/dot-jetbrains/protocol.md`, "Host link". The page's side is
 * `src/web/host.ts`. Only strings cross; text and bytes go through the page's routes, never through a message.
 */
package com.knowvah.dot.web

import com.google.gson.Gson
import com.google.gson.JsonElement
import com.google.gson.JsonObject
import com.google.gson.JsonParseException
import com.google.gson.JsonParser
import com.intellij.openapi.Disposable
import com.intellij.openapi.util.Disposer
import com.intellij.ui.jcef.JBCefBrowserBase
import com.intellij.ui.jcef.JBCefJSQuery
import org.cef.browser.CefBrowser
import org.cef.browser.CefFrame
import org.cef.handler.CefLoadHandlerAdapter
import java.util.concurrent.atomic.AtomicInteger

// Gson's default writer is safe to put into a script: it writes `<`, U+2028 and U+2029 as \u escapes, so the
// call always parses. `receive-calls.json` holds this to account, in Kotlin and by running the calls.
private val GSON = Gson()

/** The JavaScript that hands [message] to the page. */
fun receiveCall(message: JsonElement): String = "window.dotReceive(${GSON.toJson(message)});"

// A page's message is checked field by field: a field of the wrong kind reads as missing.
internal fun JsonObject.int(name: String): Int? =
    get(name)?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isNumber }?.asInt

internal fun JsonObject.bool(name: String): Boolean? =
    get(name)?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isBoolean }?.asBoolean

internal fun JsonObject.string(name: String): String? =
    get(name)?.takeIf { it.isJsonPrimitive && it.asJsonPrimitive.isString }?.asString

/** Checks what a page sent. It comes from a page, so it is not trusted: only a known `type` gets through. */
class Incoming(private val known: Set<String>) {
    private val droppedCount = AtomicInteger()

    /** How many messages were dropped: broken JSON, not an object, or a `type` this page does not send. */
    val dropped: Int get() = droppedCount.get()

    fun parse(text: String): JsonObject? {
        val message = try {
            JsonParser.parseString(text).takeIf(JsonElement::isJsonObject)?.asJsonObject
        } catch (_: JsonParseException) {
            null
        }
        if (message?.string("type") in known) return message
        droppedCount.incrementAndGet()
        return null
    }
}

/**
 * The JCEF side of the link. Make it right after the browser and before anything loads: a query made later is
 * not known to the page.
 *
 * [onMessage] runs on a browser thread.
 */
class HostLink(private val browser: JBCefBrowserBase, known: Set<String>, onMessage: (JsonObject) -> Unit) : Disposable {
    private val incoming = Incoming(known)
    private val query = JBCefJSQuery.create(browser)

    val dropped: Int get() = incoming.dropped

    init {
        Disposer.register(this, query)
        query.addHandler { text ->
            incoming.parse(text)?.let(onMessage)
            null
        }
        browser.jbCefClient.addLoadHandler(
            object : CefLoadHandlerAdapter() {
                // Again after every load: a page that is loaded again has lost the function.
                override fun onLoadEnd(cef: CefBrowser, frame: CefFrame, httpStatusCode: Int) {
                    if (!frame.isMain) return
                    cef.executeJavaScript(
                        "window.dotHost = function (text) { ${query.inject("text")} }; window.dotHostReady && window.dotHostReady();",
                        cef.url,
                        0,
                    )
                }
            },
            browser.cefBrowser,
        )
    }

    fun send(message: JsonObject) {
        val cef = browser.cefBrowser
        cef.executeJavaScript(receiveCall(message), cef.url, 0)
    }

    override fun dispose() = Unit
}
