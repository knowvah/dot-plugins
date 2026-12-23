import type { FocusedGraph } from './focus.js';
import type {
  Details, DetailsQuery, Drawings, DrawingsQuery, FinalReply, LoadStep, Query, SearchResult, WorkerReply, WorkerRequest,
} from './protocol.js';

export type LoadResult = FinalReply | { type: 'cancelled' };

export interface DataClient {
  /** Transfers `bytes` to a new worker. Replaces the open file, or a load in progress, which resolves `cancelled`. */
  load(bytes: ArrayBuffer, onProgress: (step: LoadStep) => void): Promise<LoadResult>;
  /** Undefined if a newer search or the end of the worker came first. */
  search(text: string): Promise<SearchResult | undefined>;
  /** Undefined if newer details or the end of the worker came first. */
  details(query: Omit<DetailsQuery, 'type'>): Promise<Details | undefined>;
  /** Undefined if a newer request for drawings or the end of the worker came first. */
  drawings(query: Omit<DrawingsQuery, 'type'>): Promise<Drawings | undefined>;
  /** Undefined if a newer focus or the end of the worker came first. `from` is the node that has the focus now. */
  focus(node: number, from?: number): Promise<FocusedGraph | undefined>;
  /** Ends the worker, and with it the open file. */
  close(): void;
}

interface Session {
  ask(query: Query): Promise<unknown>;
  end(): void;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Questions waiting for an answer. A newer one of the same type replaces the older. */
function createQuestions(send: (request: WorkerRequest) => void) {
  const waiting = new Map<Query['type'], { id: number; resolve(answer: unknown): void }>();
  let lastId = 0;
  return {
    ask(query: Query): Promise<unknown> {
      const id = ++lastId;
      return new Promise((resolve) => {
        waiting.get(query.type)?.resolve(undefined);
        waiting.set(query.type, { id, resolve });
        send({ type: 'ask', id, query });
      });
    },
    answer(id: number, answer: unknown): void {
      for (const [type, question] of waiting) {
        if (question.id !== id) continue;
        waiting.delete(type);
        question.resolve(answer);
      }
    },
    end(): void {
      for (const { resolve } of waiting.values()) resolve(undefined);
      waiting.clear();
    },
  };
}

interface Events {
  onProgress(step: LoadStep): void;
  onLoaded(result: LoadResult): void;
  /** A failure after a `ready` result. */
  onError(error: Error): void;
}

/** One worker and its file. It lives on after a `ready` reply, and ends after any other. */
function startSession(worker: Worker, bytes: ArrayBuffer, { onProgress, onLoaded, onError }: Events): Session {
  let isReady = false;
  let hasEnded = false;
  const questions = createQuestions((request) => worker.postMessage(request));
  const stop = () => {
    hasEnded = true;
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    questions.end();
  };
  const fail = (message: string) => {
    stop();
    if (isReady) onError(new Error(message));
    else onLoaded({ type: 'error', message });
  };
  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
    if (data.type === 'progress') return onProgress(data.step);
    if (data.type === 'answer') return questions.answer(data.id, data.answer);
    isReady = data.type === 'ready';
    if (!isReady) stop();
    onLoaded(data);
  };
  worker.onerror = ({ message }) =>
    fail(message ? `The data worker stopped: ${message}` : 'The data worker could not be started.');
  worker.onmessageerror = () => fail("The data worker's reply could not be read.");
  try {
    worker.postMessage({ type: 'open', bytes } satisfies WorkerRequest, [bytes]);
  } catch (error) {
    fail(messageOf(error));
  }
  return {
    ask: async (query) => (hasEnded ? undefined : questions.ask(query)),
    end() {
      stop();
      onLoaded({ type: 'cancelled' });
    },
  };
}

/** The only code that starts and ends data workers. */
export function createDataClient(createWorker: () => Worker, onError: (error: Error) => void): DataClient {
  let session: Session | undefined;
  const close = () => {
    session?.end();
    session = undefined;
  };
  return {
    async load(bytes, onProgress) {
      close();
      let worker: Worker;
      try {
        worker = createWorker();
      } catch (error) {
        return { type: 'error', message: messageOf(error) };
      }
      return new Promise((onLoaded) => {
        session = startSession(worker, bytes, { onProgress, onLoaded, onError });
      });
    },
    search: async (text) => (await session?.ask({ type: 'search', text })) as SearchResult | undefined,
    details: async (query) => (await session?.ask({ type: 'details', ...query })) as Details | undefined,
    drawings: async (query) => (await session?.ask({ type: 'drawings', ...query })) as Drawings | undefined,
    focus: async (node, from) => (await session?.ask({ type: 'focus', node, from })) as FocusedGraph | undefined,
    close,
  };
}
