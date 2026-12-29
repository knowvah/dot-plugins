// SPDX-License-Identifier: MIT
package com.knowvah.dot.web

import com.google.gson.JsonObject
import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.application.ModalityState
import com.intellij.openapi.util.Disposer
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

private const val OK = 200
private const val NOT_FOUND = 404

/** Hands one answer to the browser, or "not found" when there is none. */
private class Bytes(private val answer: Answer?) : CefResourceHandlerAdapter() {
    private val bytes = answer?.bytes ?: ByteArray(0)
    private var offset = 0

    override fun processRequest(request: CefRequest, callback: CefCallback): Boolean {
        callback.Continue()
        return true
    }

    override fun getResponseHeaders(response: CefResponse, responseLength: IntRef, redirectUrl: StringRef) {
        response.status = if (answer == null) NOT_FOUND else OK
        response.mimeType = (answer?.contentType ?: "text/plain").substringBefore(';')
        answer?.headers?.forEach { (name, value) -> response.setHeaderByName(name, value, true) }
        responseLength.set(bytes.size)
    }

    override fun readResponse(dataOut: ByteArray, bytesToRead: Int, bytesRead: IntRef, callback: CefCallback): Boolean {
        val count = minOf(bytesToRead, bytes.size - offset)
        bytesRead.set(count)
        if (count <= 0) return false
        System.arraycopy(bytes, offset, dataOut, 0, count)
        offset += count
        return true
    }
}

private val REFUSE = object : CefResourceRequestHandlerAdapter() {
    override fun onBeforeResourceLoad(browser: CefBrowser?, frame: CefFrame?, request: CefRequest): Boolean = true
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
            },
            cef,
        )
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
            Target.REFUSED -> REFUSE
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
