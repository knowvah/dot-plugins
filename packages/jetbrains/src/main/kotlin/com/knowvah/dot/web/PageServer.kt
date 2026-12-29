// SPDX-License-Identifier: MIT
/**
 * What the plugin's pages are served: the contract is `plans/dot-jetbrains/protocol.md`. Pure: no JCEF and no IDE
 * classes here, so every answer and every refusal is tested without a browser.
 */
package com.knowvah.dot.web

import java.net.URLDecoder
import java.security.SecureRandom
import java.util.Base64

/** Every page comes from this one origin, answered inside the IDE. `.invalid` never resolves, by RFC 2606. */
const val ORIGIN = "https://dot-jetbrains.invalid"

private const val NONCE_BYTES = 16
private const val HTML = "text/html; charset=utf-8"
private const val JAVASCRIPT = "text/javascript; charset=utf-8"
private const val POLICY_HEADER = "Content-Security-Policy"

/** The page scripts, directly under `web/` on the classpath. Nothing else there is served. */
private val SCRIPT = Regex("/web/([A-Za-z0-9-]+\\.js)")

class Answer(val bytes: ByteArray, val contentType: String, headers: Map<String, String> = emptyMap()) {
    /** Never cached: the address of a script stays the same from one version of the plugin to the next. */
    val headers: Map<String, String> = headers + ("Cache-Control" to "no-store")
}

private const val OK = 200
private const val NOT_FOUND = 404

/** The status the browser is told: there is an answer, or nothing was found. */
fun statusOf(answer: Answer?): Int = if (answer == null) NOT_FOUND else OK

/** The type the browser is told. It takes the character set from the header, so the type goes without it. */
fun mimeTypeOf(answer: Answer?): String = (answer?.contentType ?: "text/plain").substringBefore(';')

/** Hands [bytes] out in the pieces the browser asks for, one after the other. */
class Pieces(private val bytes: ByteArray) {
    private var offset = 0

    /** Copies the next piece, [max] bytes at most, to the start of [out]. Returns its length: 0 when all is out. */
    fun next(out: ByteArray, max: Int): Int {
        val count = minOf(max, bytes.size - offset)
        if (count <= 0) return 0
        System.arraycopy(bytes, offset, out, 0, count)
        offset += count
        return count
    }
}

/** A caller's own route, such as `/source` or `/file`. Null means there is no answer. */
typealias Route = (query: Map<String, String>) -> Answer?

/**
 * The two pages. The policies are those of protocol.md. Do not loosen them: they are what makes it safe to put
 * the engine's SVG into the preview as markup.
 */
enum class Page(val path: String, private val title: String, private val body: String, val incoming: Set<String>) {
    PREVIEW("/preview.html", "DOT Preview", """<div id="stage"></div>""", setOf("ready", "rendered")) {
        // Two style directives, because a nonce in plain `style-src` makes a browser ignore 'unsafe-inline', and
        // Graphviz SVG can carry `style` attributes. Scripts never get 'unsafe-inline'.
        override fun policy(nonce: String) =
            "default-src 'none'; script-src 'nonce-$nonce'; worker-src blob:; img-src data:; " +
                "style-src-elem 'nonce-$nonce'; style-src-attr 'unsafe-inline'; connect-src 'self'"
    },
    EXPLORER(
        "/explorer.html",
        "DOT Explorer",
        """<div id="changed" role="status" hidden><span id="notice"></span> <button id="reload" type="button">Reload</button></div>
<div id="stage"></div>""",
        setOf("ready", "reload", "received", "result", "layout", "controls-moved", "failed", "violation"),
    ) {
        override fun policy(nonce: String) =
            "default-src 'none'; script-src 'nonce-$nonce'; worker-src blob:; img-src blob:; " +
                "style-src 'nonce-$nonce'; connect-src 'self'"
    }, ;

    val url: String get() = "$ORIGIN$path"

    /** `preview` or `explorer`: the page's name in its files and in the log. */
    val id: String get() = path.removePrefix("/").removeSuffix(".html")

    abstract fun policy(nonce: String): String

    /** The page, made anew for each load. It never holds anything from a file. */
    fun html(nonce: String, css: String): String = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>$title</title>
<style nonce="$nonce">$css</style>
</head>
<body>
$body
<script nonce="$nonce" src="/web/$id.js"></script>
</body>
</html>"""

    internal val styles get() = "web/$id.css"
}

private fun randomNonce(): String =
    Base64.getEncoder().encodeToString(ByteArray(NONCE_BYTES).also(SecureRandom()::nextBytes))

private fun classpath(name: String): ByteArray? =
    PageServer::class.java.classLoader.getResourceAsStream(name)?.use { it.readBytes() }

private fun parseQuery(query: String?): Map<String, String> =
    query.orEmpty().split('&').filter { it.isNotEmpty() }.associate { pair ->
        val name = pair.substringBefore('=')
        URLDecoder.decode(name, Charsets.UTF_8) to URLDecoder.decode(pair.substringAfter('=', ""), Charsets.UTF_8)
    }

/** Answers requests to [ORIGIN]: the two pages, their scripts, and the routes the caller adds. */
class PageServer(
    private val routes: Map<String, Route> = emptyMap(),
    private val resource: (name: String) -> ByteArray? = ::classpath,
) {
    private fun page(page: Page): Answer {
        val nonce = randomNonce()
        val css = resource(page.styles)?.toString(Charsets.UTF_8).orEmpty()
        return Answer(page.html(nonce, css).toByteArray(), HTML, mapOf(POLICY_HEADER to page.policy(nonce)))
    }

    private fun script(path: String): Answer? {
        val name = SCRIPT.matchEntire(path)?.groupValues?.get(1) ?: return null
        return resource("web/$name")?.let { Answer(it, JAVASCRIPT) }
    }

    /** Null means no answer: the path is not one of the known ones. */
    fun answer(path: String, query: String?): Answer? {
        Page.entries.firstOrNull { it.path == path }?.let { return page(it) }
        routes[path]?.let { return it(parseQuery(query)) }
        return script(path)
    }

    /** As [answer], for a whole URL. Null as well for a URL that is not at [ORIGIN]. */
    fun answerUrl(url: String): Answer? {
        if (!url.startsWith("$ORIGIN/")) return null
        val rest = url.removePrefix(ORIGIN).substringBefore('#')
        return answer(rest.substringBefore('?'), rest.substringAfter('?', "").ifEmpty { null })
    }
}

/** Where a request of a page goes. */
enum class Target {
    /** To [ORIGIN]: answered by a [PageServer], or with "not found". Nothing reaches the network. */
    OWN,

    /** Made inside the browser, with no network: a worker's `blob:` URL of this origin, a `data:` image. */
    BROWSER,

    /** Anywhere else. Refused. */
    REFUSED,
}

fun targetOf(url: String): Target = when {
    url == ORIGIN || url.startsWith("$ORIGIN/") -> Target.OWN
    url.startsWith("blob:$ORIGIN/") || url.startsWith("data:") || url == "about:blank" -> Target.BROWSER
    else -> Target.REFUSED
}

/** A page stays at its origin: a link in a drawing must not take the browser somewhere else. */
fun mayNavigate(url: String): Boolean = targetOf(url) == Target.OWN || url == "about:blank"
