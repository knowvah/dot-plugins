// SPDX-License-Identifier: MIT
/** What the explorer's page does, with the viewer and the host passed in so tests can replace them. */
import type { createExplorer, ExplorerOptions, OpenResult } from '@knowvah/dot-explorer';
import type { FromWebview, OpenSummary, ToWebview } from '../explorer-protocol.js';

export interface PageParts {
  stage: HTMLElement;
  /** Shown while the document differs from the graph. */
  bar: HTMLElement;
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

/** Tells the host the page is ready, and returns the function that takes its messages. */
export function startPage(parts: PageParts): (message: ToWebview) => void {
  const { stage, bar, reload, post, createWorker } = parts;
  const fail = (error: Error) => post({ type: 'failed', message: error.message });
  const explorer = parts.createExplorer(stage, { createWorker, onError: fail });

  reload.addEventListener('click', () => post({ type: 'reload' }));
  post({ type: 'ready' });

  return (message) => {
    if (message.type === 'changed') {
      bar.hidden = false;
      return;
    }
    bar.hidden = true;
    // Before opening, which gives the buffer away.
    post({ type: 'received', byteLength: message.bytes.byteLength });
    explorer.open(message.bytes).then((result) => post({ type: 'result', result: summarize(result) }), fail);
  };
}
