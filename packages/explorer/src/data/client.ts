import type { FinalReply, LoadStep, WorkerReply } from './protocol.js';

export type LoadResult = FinalReply | { type: 'cancelled' };

export interface DataClient {
  /** Transfers `bytes` to a new worker. Replaces a load in progress, which resolves `cancelled`. */
  load(bytes: ArrayBuffer, onProgress: (step: LoadStep) => void): Promise<LoadResult>;
  cancel(): void;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Runs one worker until it settles. A parse cannot be interrupted, so `cancel` ends the worker. */
function startLoad(worker: Worker, bytes: ArrayBuffer, onProgress: (step: LoadStep) => void) {
  let resolve!: (result: LoadResult) => void;
  const promise = new Promise<LoadResult>((settled) => (resolve = settled));
  const settle = (result: LoadResult) => {
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    resolve(result);
  };
  const fail = (message: string) => settle({ type: 'error', message });
  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
    if (data.type === 'progress') onProgress(data.step);
    else settle(data);
  };
  worker.onerror = ({ message }) =>
    fail(message ? `The data worker stopped: ${message}` : 'The data worker could not be started.');
  worker.onmessageerror = () => fail("The data worker's reply could not be read.");
  try {
    worker.postMessage(bytes, [bytes]);
  } catch (error) {
    fail(messageOf(error));
  }
  return { promise, cancel: () => settle({ type: 'cancelled' }) };
}

/** The only code that starts and ends data workers. */
export function createDataClient(createWorker: () => Worker): DataClient {
  let cancelCurrent = () => {};
  return {
    async load(bytes, onProgress) {
      cancelCurrent();
      let worker: Worker;
      try {
        worker = createWorker();
      } catch (error) {
        return { type: 'error', message: messageOf(error) };
      }
      const { promise, cancel } = startLoad(worker, bytes, onProgress);
      cancelCurrent = cancel;
      return promise;
    },
    cancel: () => cancelCurrent(),
  };
}
