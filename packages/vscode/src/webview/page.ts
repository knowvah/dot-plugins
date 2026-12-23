// SPDX-License-Identifier: MIT
/** What the explorer's page does, with the viewer and the host passed in so tests can replace them. */
import type { createExplorer, Explorer, ExplorerOptions, OpenResult } from '@knowvah/dot-explorer';
import type { FromWebview, OpenSummary, ToWebview } from '../explorer-protocol.js';

export interface PageParts {
  stage: HTMLElement;
  /** Shown while Reload would make a difference, with the reason in `notice`. */
  bar: HTMLElement;
  notice: HTMLElement;
  reload: HTMLButtonElement;
  post(message: FromWebview): void;
  createWorker: ExplorerOptions['createWorker'];
  createExplorer: typeof createExplorer;
}

function summarize(result: OpenResult): OpenSummary {
  if (result.status !== 'error') return result;
  const { message: _, ...summary } = result;
  return summary;
}

/**
 * Lets the explorer's shortcuts work at once: they need the focus to be on the graph, but VS Code
 * gives it to the page. A page without the focus is left alone, so it is never taken from an editor.
 */
function focusGraph(stage: HTMLElement): void {
  if (!document.hasFocus() || document.activeElement !== document.body) return;
  stage.querySelector<HTMLElement>('[role="application"]')?.focus();
}

interface Pending {
  resolve(bytes: ArrayBuffer): void;
  reject(error: Error): void;
}

/** Layouts run in the extension host. Each has a number, so that a late answer to an old one is ignored. */
function createLayouts(post: PageParts['post']) {
  const pending = new Map<number, Pending>();
  let last = 0;
  return {
    run(signal: AbortSignal): Promise<ArrayBuffer> {
      const layout = ++last;
      signal.addEventListener('abort', () => {
        if (pending.delete(layout)) post({ type: 'cancel-layout', layout });
      }, { once: true });
      return new Promise((resolve, reject) => {
        pending.set(layout, { resolve, reject });
        post({ type: 'lay-out', layout });
      });
    },
    receive(message: Extract<ToWebview, { type: 'laid-out' | 'layout-failed' }>): void {
      const { layout } = message;
      const waiting = pending.get(layout);
      pending.delete(layout);
      if (message.type === 'laid-out') waiting?.resolve(message.bytes);
      else waiting?.reject(new Error(message.message));
    },
  };
}

/** Tells the host the page is ready, and returns the function that takes its messages. */
export function startPage(parts: PageParts): (message: ToWebview) => void {
  const { stage, bar, notice, reload, post, createWorker } = parts;
  const fail = (error: Error) => post({ type: 'failed', message: error.message });
  let explorer: Explorer | undefined;
  const layouts = createLayouts(post);
  let lastOpen = 0;
  const showBar = (reason: string) => {
    notice.textContent = reason;
    bar.hidden = false;
  };
  const open = async ({ bytes, controlsCorner }: Extract<ToWebview, { type: 'open' }>): Promise<void> => {
    // Not before, because the corner comes with the file.
    explorer ??= parts.createExplorer(stage, {
      createWorker,
      controlsCorner,
      onControlsMoved: (corner) => post({ type: 'controls-moved', corner }),
      onError: fail,
    });
    const id = ++lastOpen;
    const result = await explorer.open(bytes, { layout: layouts.run });
    // Not replaced by another file, so the user pressed Cancel.
    if (result.status === 'cancelled' && id === lastOpen) showBar('Layout cancelled');
    focusGraph(stage);
    post({ type: 'result', result: summarize(result) });
  };

  addEventListener('focus', () => focusGraph(stage));
  reload.addEventListener('click', () => post({ type: 'reload' }));
  post({ type: 'ready' });

  return (message) => {
    if (message.type === 'changed') return showBar('File changed');
    if (message.type !== 'open') return layouts.receive(message);
    bar.hidden = true;
    // Before opening, which gives the buffer away.
    post({ type: 'received', byteLength: message.bytes.byteLength });
    open(message).catch(fail);
  };
}
