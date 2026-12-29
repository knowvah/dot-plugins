// SPDX-License-Identifier: MIT
/**
 * The script the plugin loads into the IDE's Markdown preview. It only connects the real parts; what it does is
 * in `bridge.ts`. The drawing is made on the preview's main thread, as in VS Code's Markdown preview.
 */
import { renderDotSvg, resolveConfig } from '@knowvah/dot-core';
import type { EngineName } from '@knowvah/dot-engine';
import { readSettings, startBridge } from './bridge.js';

/** The pipe the Markdown plugin gives its preview. Experimental there, so it may be missing. */
interface MessagePipe {
  subscribe(tag: string, callback: (data: string) => void): void;
}

interface PreviewWindow {
  /** Set by a small script that Kotlin generates and the preview loads before this one. */
  dotMarkdownSettings?: unknown;
  __IntelliJTools?: { messagePipe?: MessagePipe };
}

const SETTINGS_MESSAGE = 'dot.settings';

const preview = window as PreviewWindow;

const bridge = startBridge({
  document,
  render: (dot, engine, useCurrentColor) => renderDotSvg(dot, engine as EngineName, resolveConfig({ useCurrentColor })),
  settings: readSettings(preview.dotMarkdownSettings),
});

/** True once the pipe was there to listen on. */
function listen(): boolean {
  const pipe = preview.__IntelliJTools?.messagePipe;
  pipe?.subscribe(SETTINGS_MESSAGE, (data) => bridge.setSettings(readSettings(data)));
  return pipe !== undefined;
}

// The preview's own scripts may come after this one.
if (!listen()) window.addEventListener('load', listen, { once: true });
