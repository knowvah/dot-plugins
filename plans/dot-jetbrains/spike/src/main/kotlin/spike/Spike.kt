package spike

import com.intellij.ide.AppLifecycleListener
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.util.Disposer
import com.intellij.ui.jcef.JBCefApp
import com.intellij.ui.jcef.JBCefBrowser
import com.intellij.ui.jcef.JBCefBrowserBase
import com.intellij.ui.jcef.JBCefJSQuery
import org.cef.CefSettings
import org.cef.browser.CefBrowser
import org.cef.browser.CefFrame
import org.cef.callback.CefCallback
import org.cef.handler.CefDisplayHandlerAdapter
import org.cef.handler.CefLoadHandlerAdapter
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
import java.io.File
import javax.swing.JFrame
import javax.swing.SwingUtilities
import javax.swing.Timer

private const val ORIGIN = "https://dotspike"
private const val NONCE = "c3Bpa2Vub25jZQ=="
private const val POLICY =
    "default-src 'none'; script-src 'nonce-$NONCE'; worker-src blob:; img-src blob:; " +
        "style-src 'nonce-$NONCE'; connect-src 'self'"
private const val MODE_LIMIT_MS = 12 * 60 * 1000

class SpikeStarter : AppLifecycleListener {
    override fun appStarted() {
        SwingUtilities.invokeLater { Spike.start() }
    }
}

class Bytes(private val bytes: ByteArray, private val mime: String, private val policy: Boolean) :
    CefResourceHandlerAdapter() {
    private var offset = 0

    override fun processRequest(request: CefRequest, callback: CefCallback): Boolean {
        callback.Continue()
        return true
    }

    override fun getResponseHeaders(response: CefResponse, responseLength: IntRef, redirectUrl: StringRef) {
        response.mimeType = mime
        response.status = 200
        if (policy) response.setHeaderByName("Content-Security-Policy", POLICY, true)
        responseLength.set(bytes.size)
    }

    override fun readResponse(dataOut: ByteArray, bytesToRead: Int, bytesRead: IntRef, callback: CefCallback): Boolean {
        if (offset >= bytes.size) {
            bytesRead.set(0)
            return false
        }
        val count = minOf(bytesToRead, bytes.size - offset)
        System.arraycopy(bytes, offset, dataOut, 0, count)
        offset += count
        bytesRead.set(count)
        return true
    }
}

object Spike {
    private val out = File(System.getProperty("spike.out"))
    private val graphs = File(System.getProperty("spike.graphs"))
    private val modes = System.getProperty("spike.modes").split(",")

    private fun note(line: String) = File(out, "spike.log").appendText("$line\n")

    fun start() {
        out.mkdirs()
        note("supported=${JBCefApp.isSupported()}")
        if (!JBCefApp.isSupported()) return finish()
        runMode(0)
    }

    private fun finish() {
        File(out, "DONE").writeText("done\n")
        ApplicationManager.getApplication().exit(true, true, false)
    }

    private fun resource(name: String): ByteArray =
        Spike::class.java.getResourceAsStream("/spike/$name")!!.use { it.readBytes() }

    private fun serve(url: String): CefResourceHandler? {
        val path = url.removePrefix(ORIGIN).substringBefore('?')
        return when {
            path == "/index.html" -> Bytes(
                resource("index.html").toString(Charsets.UTF_8).replace("NONCE", NONCE).toByteArray(),
                "text/html",
                true,
            )
            path == "/probe.js" -> Bytes(resource("probe.js"), "text/javascript", false)
            path.startsWith("/graph/") -> Bytes(File(graphs, path.removePrefix("/graph/")).readBytes(), "application/octet-stream", false)
            else -> null
        }
    }

    private fun runMode(index: Int) {
        if (index >= modes.size) return finish()
        val mode = modes[index]
        val console = File(out, "console-$mode.log")
        val browser = JBCefBrowser.createBuilder().setOffScreenRendering(mode == "osr").build()
        val cef = browser.cefBrowser
        val client = browser.jbCefClient
        val frame = JFrame("dot jcef spike ($mode)")
        var ended = false
        lateinit var limit: Timer

        fun end(reason: String) = SwingUtilities.invokeLater {
            if (ended) return@invokeLater
            ended = true
            limit.stop()
            note("$mode ended: $reason")
            frame.dispose()
            Disposer.dispose(browser)
            // A pause, so the next browser does not start while this one is going away.
            Timer(1500) { runMode(index + 1) }.apply { isRepeats = false }.start()
        }
        limit = Timer(MODE_LIMIT_MS) { end("time limit") }.apply { isRepeats = false }

        val query = JBCefJSQuery.create(browser as JBCefBrowserBase)
        query.addHandler { text ->
            File(out, "jsquery-$mode.txt").writeText("${text.length} characters\n")
            null
        }
        client.addRequestHandler(
            object : CefRequestHandlerAdapter() {
                override fun getResourceRequestHandler(
                    browser: CefBrowser?,
                    frame: CefFrame?,
                    request: CefRequest,
                    isNavigation: Boolean,
                    isDownload: Boolean,
                    requestInitiator: String?,
                    disableDefaultHandling: BoolRef?,
                ): CefResourceRequestHandler? {
                    if (!request.url.startsWith(ORIGIN)) return null
                    return object : CefResourceRequestHandlerAdapter() {
                        override fun getResourceHandler(b: CefBrowser?, f: CefFrame?, r: CefRequest): CefResourceHandler? =
                            serve(r.url)
                    }
                }

                override fun onRenderProcessTerminated(
                    browser: CefBrowser?,
                    status: CefRequestHandler.TerminationStatus?,
                    errorCode: Int,
                    errorString: String?,
                ) {
                    console.appendText("RENDER PROCESS TERMINATED status=$status code=$errorCode text=$errorString\n")
                    end("render process terminated: $status")
                }
            },
            cef,
        )
        client.addDisplayHandler(
            object : CefDisplayHandlerAdapter() {
                override fun onConsoleMessage(
                    browser: CefBrowser?,
                    level: CefSettings.LogSeverity?,
                    message: String?,
                    source: String?,
                    line: Int,
                ): Boolean {
                    val text = message.orEmpty()
                    if (text.startsWith("SPIKE_RESULT ")) {
                        File(out, "result-$mode.json").writeText(text.removePrefix("SPIKE_RESULT "))
                    } else {
                        console.appendText("[$level] $text\n")
                    }
                    if (text.startsWith("SPIKE_END")) end("page finished")
                    return false
                }
            },
            cef,
        )
        client.addLoadHandler(
            object : CefLoadHandlerAdapter() {
                override fun onLoadEnd(b: CefBrowser?, f: CefFrame?, httpStatusCode: Int) {
                    console.appendText("load end $httpStatusCode\n")
                    cef.executeJavaScript("window.__jsq = function (s) { ${query.inject("s")} };", cef.url, 0)
                }
            },
            cef,
        )

        frame.contentPane.add(browser.component)
        frame.setSize(1280, 930)
        frame.setLocation(40, 40)
        frame.isAlwaysOnTop = true
        frame.isVisible = true
        limit.start()
        note("$mode started, osr=${browser.isOffScreenRendering}")
        browser.loadURL("$ORIGIN/index.html?mode=$mode")
    }
}
