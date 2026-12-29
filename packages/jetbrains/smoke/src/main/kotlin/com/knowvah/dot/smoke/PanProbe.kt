package com.knowvah.dot.smoke

import com.intellij.ui.jcef.JBCefBrowser
import com.intellij.ui.jcef.JBCefBrowserBase
import com.intellij.util.ui.UIUtil
import org.cef.CefSettings
import org.cef.browser.CefBrowser
import org.cef.handler.CefDisplayHandlerAdapter
import javax.swing.JComponent

// The path of the explorer's own benchmark (packages/explorer/bench/drive.ts), as the JCEF trial ran it: ten seconds
// of dragging and wheel zoom on the graph, with the time of every frame. It prints one line, numbers only.
private const val PAN_SOURCE = """(async () => {
  const say = (text) => console.log('$PAN_LINE ' + text);
  try {
    const target = document.querySelector('#stage [role="application"]');
    if (!target) return say('failed');
    const STEPS = [
      { end: 0.1, pan: 300, zoom: 1 },
      { end: 0.2, pan: 0, zoom: 1 },
      { end: 0.5, pan: 0, zoom: 50 },
      { end: 0.8, pan: 2560, zoom: 50 },
      { end: 1, pan: 2560, zoom: 1 },
    ];
    const PATH_MS = 10000;
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const box = target.getBoundingClientRect();
    const clientX = box.left + box.width * 0.5;
    const clientY = box.top + box.height * 0.5;
    const at = (progress) => {
      const index = STEPS.findIndex((step) => progress <= step.end);
      const to = STEPS[index];
      const from = STEPS[index - 1] || { end: 0, pan: 0, zoom: 1 };
      const share = (progress - from.end) / (to.end - from.end);
      return { pan: from.pan + (to.pan - from.pan) * share, zoom: from.zoom * Math.pow(to.zoom / from.zoom, share) };
    };
    const send = (type, pan) =>
      target.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX: clientX + pan, clientY, bubbles: true }));
    const start = await nextFrame();
    const times = [start];
    let last = at(0);
    send('pointerdown', 0);
    while (times[times.length - 1] - start < PATH_MS) {
      const now = at(Math.min(1, (times[times.length - 1] - start) / PATH_MS));
      if (now.pan !== last.pan) send('pointermove', now.pan);
      if (now.zoom !== last.zoom) {
        const deltaY = -Math.log(now.zoom / last.zoom) / 0.002;
        target.dispatchEvent(new WheelEvent('wheel', { deltaY, clientX, clientY, bubbles: true, cancelable: true }));
      }
      last = now;
      times.push(await nextFrame());
    }
    send('pointerup', last.pan);
    const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => a - b);
    const seconds = (times[times.length - 1] - times[0]) / 1000;
    say((gaps.length / seconds).toFixed(1) + ' ' + gaps[Math.floor(gaps.length * 0.99)].toFixed(1));
  } catch (error) {
    say('failed');
  }
})();
"""

/** Pans and zooms the graph in an explorer tab's page, and keeps what the page measured. */
class PanProbe private constructor() {
    /** Null until the page has finished the path. */
    @Volatile
    var pan: Pan? = null
        private set

    private fun listener() = object : CefDisplayHandlerAdapter() {
        override fun onConsoleMessage(browser: CefBrowser?, level: CefSettings.LogSeverity?, message: String?, source: String?, line: Int): Boolean {
            panFrom(message.orEmpty())?.let { pan = it }
            return false
        }
    }

    companion object {
        /** Starts the path in the page that [tab] shows. Null if the tab holds no browser. */
        fun start(tab: JComponent): PanProbe? {
            val browser = browserIn(tab) ?: return null
            val probe = PanProbe()
            browser.jbCefClient.addDisplayHandler(probe.listener(), browser.cefBrowser)
            browser.cefBrowser.executeJavaScript(PAN_SOURCE, browser.cefBrowser.url, 0)
            return probe
        }

        // The IDE marks a browser's own component with the browser.
        private fun browserIn(tab: JComponent): JBCefBrowser? =
            UIUtil.uiTraverser(tab).filter(JComponent::class.java)
                .map { it.getClientProperty(JBCefBrowserBase.JBCEFBROWSER_INSTANCE_PROP) as? JBCefBrowser }
                .firstOrNull { it != null }
    }
}
