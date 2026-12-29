// SPDX-License-Identifier: MIT
/**
 * What the explorer's page does, with the viewer, the fetch and the layouts passed in so tests can replace them.
 * `startPage` of `packages/vscode/src/webview/page.ts`, with two differences: the file is fetched from the page's
 * own origin (no message carries bytes), and a layout runs in a worker of this page, not in the host.
 */
import type { createExplorer, Explorer, ExplorerOptions, OpenResult } from '@knowvah/dot-explorer';
import type { FromExplorer, OpenSummary, ToExplorer } from '../protocol.js';
import { applyTheme } from '../theme.js';
import { LayoutError, type Layouts } from './layouts.js';

export interface PageParts {
  stage: HTMLElement;
  /** Shown while Reload would make a difference, with the reason in `notice`. */
  bar: HTMLElement;
  notice: HTMLElement;
  reload: HTMLButtonElement;
  /** Carries the theme's colours as CSS variables, for the bar. */
  root: HTMLElement;
  post(message: FromExplorer): void;
  createWorker: ExplorerOptions['createWorker'];
  createExplorer: typeof createExplorer;
  /** Rejects if the file is no longer there: Kotlin keeps the newest version only. */
  fetchBytes(url: string): Promise<ArrayBuffer>;
  layouts: Layouts;
  /** Milliseconds, for how long a layout took. */
  now(): number;
}

type Open = Extract<ToExplorer, { type: 'open' }>;

const fileUrl = ({ version }: Open): string => `/file?v=${version}`;

function summarize(result: OpenResult): OpenSummary {
  if (result.status !== 'error') return result;
  const { message: _, ...summary } = result;
  return summary;
}

/**
 * Lets the explorer's shortcuts work at once: they need the focus to be on the graph, but the IDE gives it to
 * the page. A page without the focus is left alone, so it is never taken from an editor.
 */
function focusGraph(stage: HTMLElement): void {
  if (!document.hasFocus() || document.activeElement !== document.body) return;
  stage.querySelector<HTMLElement>('[role="application"]')?.focus();
}

/** The bytes in a buffer that holds nothing else, as the viewer takes them. */
function ownBuffer(bytes: Uint8Array): ArrayBuffer {
  const { buffer, byteOffset, byteLength } = bytes;
  const whole = byteOffset === 0 && byteLength === buffer.byteLength;
  return (whole ? buffer : buffer.slice(byteOffset, byteOffset + byteLength)) as ArrayBuffer;
}

/** The viewer's `layout` for one file: lays it out in a worker, and tells Kotlin how it went. Never the graph's text. */
function layoutFor(file: Open, { post, fetchBytes, layouts, now }: PageParts) {
  const { engine, layoutProblem } = file;
  return async (signal: AbortSignal): Promise<ArrayBuffer> => {
    // The last layout of this file ended the page's process. Not again: Kotlin sent the sentence to show.
    if (layoutProblem !== undefined) throw new Error(layoutProblem);
    // Fetched again, because the viewer has taken the first copy. The worker takes this one.
    const source = new Uint8Array(await fetchBytes(fileUrl(file)));
    signal.throwIfAborted();
    // Before the worker starts: if the page's process ends, this is all Kotlin knows.
    post({ type: 'layout', state: 'started', engine });
    const startedAt = now();
    try {
      const laidOut = await layouts.run({ source, engine }, signal);
      post({ type: 'layout', state: 'done', engine, ms: Math.round(now() - startedAt) });
      return ownBuffer(laidOut);
    } catch (error) {
      if (signal.aborted) post({ type: 'layout', state: 'cancelled', engine });
      else post({ type: 'layout', state: 'failed', engine, problem: error instanceof LayoutError ? error.problem : 'failed' });
      throw error;
    }
  };
}

/** Answers the function that takes Kotlin's messages. The script says `ready` once that function listens. */
export function startPage(parts: PageParts): (message: ToExplorer) => void {
  const { stage, bar, notice, reload, post, createWorker } = parts;
  const fail = (error: Error) => post({ type: 'failed', message: error.message });
  let explorer: Explorer | undefined;
  let lastOpen = 0;
  const showBar = (reason: string) => {
    notice.textContent = reason;
    bar.hidden = false;
  };
  const open = async (file: Open): Promise<void> => {
    const id = ++lastOpen;
    let bytes: ArrayBuffer;
    try {
      bytes = await parts.fetchBytes(fileUrl(file));
    } catch (error) {
      // A file that a newer one replaced is no longer kept, and no longer wanted.
      if (id === lastOpen) throw error;
      return;
    }
    if (id !== lastOpen) return;
    // Before opening, which gives the buffer away.
    post({ type: 'received', byteLength: bytes.byteLength });
    // Not before, because the corner comes with the file.
    explorer ??= parts.createExplorer(stage, {
      createWorker,
      controlsCorner: file.controlsCorner,
      onControlsMoved: (corner) => post({ type: 'controls-moved', corner }),
      onError: fail,
    });
    const result = await explorer.open(bytes, { layout: layoutFor(file, parts) });
    // Not replaced by another file, so the user pressed Cancel.
    if (result.status === 'cancelled' && id === lastOpen) showBar('Layout cancelled');
    focusGraph(stage);
    post({ type: 'result', result: summarize(result) });
  };

  addEventListener('focus', () => focusGraph(stage));
  reload.addEventListener('click', () => post({ type: 'reload' }));

  return (message) => {
    if (message.type === 'changed') return showBar('File changed');
    if (message.type === 'theme') return applyTheme(parts.root, message.colors);
    bar.hidden = true;
    open(message).catch(fail);
  };
}
