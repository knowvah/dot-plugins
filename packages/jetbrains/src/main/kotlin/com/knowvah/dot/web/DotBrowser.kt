// SPDX-License-Identifier: MIT
package com.knowvah.dot.web

import com.google.gson.JsonObject
import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.application.ModalityState
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.util.registry.Registry
import com.intellij.ui.components.JBLabel
import com.intellij.ui.jcef.JBCefApp
import com.intellij.ui.jcef.JBCefBrowser
import com.knowvah.dot.DotPlugin
import org.cef.CefSettings
import org.cef.browser.CefBrowser
import org.cef.browser.CefFrame
import org.cef.callback.CefCallback
import org.cef.handler.CefDisplayHandlerAdapter
import org.cef.handler.CefLifeSpanHandlerAdapter
import org.cef.handler.CefRequestHandler
import org.cef.handler.CefRequestHandlerAdapter
import org.cef.handler.CefResourceHandler
import org.cef.handler.CefResourceHandlerAdapter
import org.cef.handler.CefResourceRequestHandler
import org.cef.handler.CefResourceRequestHandlerAdapter
import org.cef.misc.BoolRef
import org.cef.misc.IntRef
import org.cef.misc.StringRef
import org.cef.network.CefRequest
import org.cef.network.CefResponse
import javax.swing.JComponent
import javax.swing.SwingConstants

const val NO_JCEF =
    "The DOT preview and explorer need the IDE's embedded browser (JCEF), which this IDE runs without. " +
        "Editing is unaffected."

/** The IDE's own setting for how often an off-screen browser may draw, in frames a second. 0 means none. */
private const val FRAME_RATE_KEY = "ide.browser.jcef.osr.framerate"

/** What IntelliJ 2026.3 sets by itself. */
private const val FRAME_RATE = 120

/**
 * The frame rate to ask a new browser for, or null to leave it as it is. [configured] is the IDE's setting and
 * [current] what the browser has.
 *
 * IntelliJ 2026.2 leaves a page's browser at Chromium's 30 frames a second, and does not apply its setting even
 * when one is made: moving through a graph is then half as smooth as the explorer is made to be. 2026.3 sets 120.
 */
fun frameRateToAsk(configured: Int, current: Int): Int? {
    if (configured > 0) return configured.takeIf { it != current }
    return FRAME_RATE.takeIf { current < it }
}

/** What an editor needs of its page. */
interface PageHandle {
    /** Sends to the page. */
    fun send(message: JsonObject)

    /** Loads the page again, with a new nonce. The page says `ready` again when it listens. */
    fun reload()
}

/**
 * One page in an embedded browser: the preview or the explorer. It answers the page's origin from [routes] and
 * the plugin's own resources, refuses everything else, and carries messages both ways. The editors stay thin.
 *
 * [onMessage] and [onCrash] run on the UI thread, and never after `dispose()`.
 */
class DotBrowser(
    private val page: Page,
    routes: Map<String, Route>,
    private val onMessage: (JsonObject) -> Unit,
    private val onCrash: (status: String) -> Unit,
    supported: Boolean = JBCefApp.isSupported(),
) : PageHandle, Disposable {
    private val server = PageServer(routes)

    // 2026.3 always draws off screen, whatever is asked for; nothing is asked for here.
    private val browser: JBCefBrowser? = if (supported) JBCefBrowser.createBuilder().build() else null
    private val link: HostLink? = browser?.let { HostLink(it, page.incoming) { message -> onUi { onMessage(message) } } }

    @Volatile
    private var disposed = false

    val component: JComponent = browser?.component ?: JBLabel(NO_JCEF, SwingConstants.CENTER)

    init {
        browser?.let { started ->
            Disposer.register(this, started)
            Disposer.register(this, link!!)
            attach(started)
            started.loadURL(page.url)
        }
    }

    private fun onUi(run: () -> Unit) =
        ApplicationManager.getApplication().invokeLater({ if (!disposed) run() }, ModalityState.any())

    private fun attach(started: JBCefBrowser) {
        val client = started.jbCefClient
        val cef = started.cefBrowser
        client.addRequestHandler(requests(), cef)
        client.addDisplayHandler(console(), cef)
        client.addLifeSpanHandler(
            object : CefLifeSpanHandlerAdapter() {
                override fun onBeforePopup(browser: CefBrowser?, frame: CefFrame?, targetUrl: String?, targetFrameName: String?) = true

                override fun onAfterCreated(browser: CefBrowser) = askForFrameRate(browser)
            },
            cef,
        )
    }

    private fun askForFrameRate(cef: CefBrowser) {
        val configured = Registry.intValue(FRAME_RATE_KEY, 0)
        cef.windowlessFrameRate
            .thenAccept { current -> frameRateToAsk(configured, current)?.let(cef::setWindowlessFrameRate) }
            .exceptionally {
                DotPlugin.LOG.info("The ${page.id} page's frame rate could not be read, so it stays as the IDE made it.")
                null
            }
    }

    private fun requests() = object : CefRequestHandlerAdapter() {
        override fun onBeforeBrowse(browser: CefBrowser?, frame: CefFrame?, request: CefRequest, userGesture: Boolean, isRedirect: Boolean) =
            !mayNavigate(request.url)

        override fun getResourceRequestHandler(
            browser: CefBrowser?,
            frame: CefFrame?,
            request: CefRequest,
            isNavigation: Boolean,
            isDownload: Boolean,
            requestInitiator: String?,
            disableDefaultHandling: BoolRef?,
        ): CefResourceRequestHandler? = when (targetOf(request.url)) {
            Target.OWN -> object : CefResourceRequestHandlerAdapter() {
                override fun getResourceHandler(b: CefBrowser?, f: CefFrame?, r: CefRequest): CefResourceHandler =
                    Bytes(server.answerUrl(r.url))
            }
            Target.BROWSER -> null
            Target.REFUSED -> object : CefResourceRequestHandlerAdapter() {
                override fun onBeforeResourceLoad(b: CefBrowser?, f: CefFrame?, r: CefRequest): Boolean = true
            }
        }

        override fun onRenderProcessTerminated(
            browser: CefBrowser?,
            status: CefRequestHandler.TerminationStatus?,
            errorCode: Int,
            errorString: String?,
        ) {
            DotPlugin.LOG.info("The ${page.id} page's process ended: $status")
            onUi { onCrash(status?.name.orEmpty()) }
        }
    }

    // A page's console may quote a graph, so it is only for someone who turned debug logging on.
    private fun console() = object : CefDisplayHandlerAdapter() {
        override fun onConsoleMessage(browser: CefBrowser?, level: CefSettings.LogSeverity?, message: String?, source: String?, line: Int): Boolean {
            val worthLogging = level == CefSettings.LogSeverity.LOGSEVERITY_WARNING || level == CefSettings.LogSeverity.LOGSEVERITY_ERROR
            if (worthLogging) DotPlugin.LOG.debug("${page.id} page console: $message")
            return false
        }
    }

    /** Hands one answer to the browser, or "not found" when there is none. */
    private class Bytes(private val answer: Answer?) : CefResourceHandlerAdapter() {
        private val pieces = Pieces(answer?.bytes ?: ByteArray(0))

        override fun processRequest(request: CefRequest, callback: CefCallback): Boolean {
            callback.Continue()
            return true
        }

        override fun getResponseHeaders(response: CefResponse, responseLength: IntRef, redirectUrl: StringRef) {
            response.status = statusOf(answer)
            response.mimeType = mimeTypeOf(answer)
            answer?.headers?.forEach { (name, value) -> response.setHeaderByName(name, value, true) }
            responseLength.set(answer?.bytes?.size ?: 0)
        }

        override fun readResponse(dataOut: ByteArray, bytesToRead: Int, bytesRead: IntRef, callback: CefCallback): Boolean {
            val count = pieces.next(dataOut, bytesToRead)
            bytesRead.set(count)
            return count > 0
        }
    }

    /** Does nothing without a browser. */
    override fun send(message: JsonObject) {
        link?.send(message)
    }

    // Not `loadURL`: once the page's process has ended, the browser ignores a load of the address it already shows.
    override fun reload() {
        browser?.cefBrowser?.reload()
    }

    override fun dispose() {
        disposed = true
    }
}
