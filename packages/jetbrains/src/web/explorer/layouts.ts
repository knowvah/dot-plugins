// SPDX-License-Identifier: MIT
/**
 * Runs each layout in a worker of its own, which can be ended at any time. What `layout-service.ts` is in the VS
 * Code extension, where a layout has a process of its own.
 *
 * Running out of memory is not here: it ends the page's whole process, which Kotlin sees. It then opens the file
 * again with the sentence to show (`layoutProblem`).
 */
import type { LayoutProblem } from '../protocol.js';
import type { LayoutReply, LayoutRequest } from './layout-request.js';

const HOUR_MS = 3_600_000;
export const LAYOUT_LIMIT_MS = 2 * HOUR_MS;
const OTHER_ENGINE = 'Another engine may manage it: use Select Layout Engine.';

/** `message` is for the user only, because it may quote the graph. `problem` can be logged. */
export class LayoutError extends Error {
  constructor(readonly problem: LayoutProblem, message: string) {
    super(message);
  }
}

/** The part of a `Worker` a layout uses. It gets one `LayoutRequest` and answers one `LayoutReply`. */
export interface LayoutWorker {
  onmessage: ((this: Worker, event: MessageEvent<LayoutReply>) => unknown) | null;
  onerror: ((this: AbstractWorker, event: ErrorEvent) => unknown) | null;
  postMessage(request: LayoutRequest, transfer: Transferable[]): void;
  terminate(): void;
}

export interface LayoutsParts {
  createWorker(): LayoutWorker;
  /** Answers the function that stops the timer. */
  startTimer(run: () => void, ms: number): () => void;
}

export interface Layouts {
  /**
   * Rejects with a `LayoutError`, or with the signal's reason once it aborts. Takes the request's bytes: they go
   * to the worker. One layout runs at a time: a new one ends the one before, which rejects as cancelled.
   */
  run(request: LayoutRequest, signal: AbortSignal): Promise<Uint8Array>;
}

/** The request with its bytes alone in a buffer of their own, to hand over. */
function handedOver(request: LayoutRequest): LayoutRequest {
  const { source, engine } = request;
  return source.byteLength === source.buffer.byteLength ? request : { engine, source: source.slice() };
}

export function createLayouts({ createWorker, startTimer }: LayoutsParts, limitMs = LAYOUT_LIMIT_MS): Layouts {
  /** Ends the layout that is running, as cancelled. */
  let replace: (() => void) | undefined;

  function runIn(worker: LayoutWorker, request: LayoutRequest, signal: AbortSignal): Promise<Uint8Array> {
    const { engine } = request;
    const ended = new AbortController();
    // Set as the promise starts, which is before it can end.
    let stopTimer!: () => void;
    let replaceThis: (() => void) | undefined;
    return new Promise<Uint8Array>((resolve, reject) => {
      stopTimer = startTimer(() => {
        reject(new LayoutError('out of time', `The ${engine} layout was stopped after ${limitMs / HOUR_MS} hours. ${OTHER_ENGINE}`));
      }, limitMs);
      signal.addEventListener('abort', () => reject(signal.reason), { once: true, signal: ended.signal });
      replaceThis = replace = () => reject(new DOMException('A newer layout took the place of this one.', 'AbortError'));
      worker.onmessage = ({ data }) => ('source' in data ? resolve(data.source) : reject(new LayoutError('failed', data.error)));
      // The browser's own words for it may quote the graph, so they are not passed on.
      worker.onerror = () => reject(new LayoutError('stopped unexpectedly', `The ${engine} layout stopped unexpectedly.`));
      worker.postMessage(request, [request.source.buffer]);
    }).finally(() => {
      // Whatever the worker or the timer says after this changes nothing: a promise settles once.
      stopTimer();
      ended.abort();
      worker.terminate();
      if (replace === replaceThis) replace = undefined;
    });
  }

  return {
    async run(request, signal) {
      signal.throwIfAborted();
      replace?.();
      let worker: LayoutWorker;
      try {
        worker = createWorker();
      } catch (error) {
        throw new LayoutError('stopped unexpectedly', `The layout could not be run: ${(error as Error).message}`);
      }
      return runIn(worker, handedOver(request), signal);
    },
  };
}
