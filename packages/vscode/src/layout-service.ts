// SPDX-License-Identifier: MIT
/** Runs each layout in a process of its own, which can be ended at any time. No `vscode` dependency. */
import { type ChildProcess, fork } from 'node:child_process';
import type { LayoutReply, LayoutRequest } from './layout-request.js';

const HOUR_MS = 3_600_000;
export const LAYOUT_LIMIT_MS = 2 * HOUR_MS;
/** V8 prints the first when it gives up, and Node the second when a thread reaches its own limit. */
const OUT_OF_MEMORY = /heap out of memory|ERR_WORKER_OUT_OF_MEMORY/;
/** Enough of the end of the output to find the line above. */
const OUTPUT_KEPT = 20_000;
const OTHER_ENGINE = 'Another engine may manage it: run "DOT: Select Layout Engine".';

export type LayoutProblem = 'out of time' | 'out of memory' | 'stopped unexpectedly' | 'failed';

/** `message` is for the user only, because it may quote the graph. `problem` can be logged. */
export class LayoutError extends Error {
  constructor(readonly problem: LayoutProblem, message: string) {
    super(message);
  }
}

export interface LayoutService {
  /** Rejects with a `LayoutError`, or with the signal's reason once it aborts. */
  run(request: LayoutRequest, signal: AbortSignal): Promise<Uint8Array>;
  /** Ends every running layout. */
  dispose(): void;
}

function start(processPath: string): ChildProcess {
  return fork(processPath, [], {
    // VS Code's own program acts as plain Node with this.
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    execArgv: [], // Not the host's own, such as its debugger port.
    serialization: 'advanced',
    stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
  });
}

function exitError(engine: string, output: string): LayoutError {
  return OUT_OF_MEMORY.test(output)
    ? new LayoutError('out of memory', `The ${engine} layout ran out of memory. ${OTHER_ENGINE}`)
    : new LayoutError('stopped unexpectedly', `The ${engine} layout stopped unexpectedly.`);
}

function runIn(child: ChildProcess, request: LayoutRequest, signal: AbortSignal, limitMs: number) {
  const { engine } = request;
  return new Promise<Uint8Array>((resolve, reject) => {
    let output = '';
    child.stderr!.setEncoding('utf8').on('data', (text: string) => (output = (output + text).slice(-OUTPUT_KEPT)));
    signal.addEventListener('abort', () => reject(signal.reason), { once: true, signal: ended(child) });
    const timer = setTimeout(() => {
      reject(new LayoutError('out of time', `The ${engine} layout was stopped after ${limitMs / HOUR_MS} hours. ${OTHER_ENGINE}`));
    }, limitMs);
    child.once('message', (reply: LayoutReply) =>
      'source' in reply ? resolve(reply.source) : reject(new LayoutError('failed', reply.error)));
    child.once('error', (error) => reject(new LayoutError('stopped unexpectedly', `The layout could not be run: ${error.message}`)));
    // After `close`, all output has arrived. Nothing changes if the promise is already settled.
    child.once('close', () => {
      clearTimeout(timer);
      reject(exitError(engine, output));
    });
    child.send(request, () => {}); // A failure to send shows as `error` or `close`.
  });
}

/** Aborts when the process has ended, to remove listeners. */
function ended(child: ChildProcess): AbortSignal {
  const controller = new AbortController();
  child.once('close', () => controller.abort());
  return controller.signal;
}

export function createLayoutService(processPath: string, limitMs = LAYOUT_LIMIT_MS): LayoutService {
  const running = new Set<ChildProcess>();
  return {
    async run(request, signal) {
      signal.throwIfAborted();
      const child = start(processPath);
      running.add(child);
      try {
        return await runIn(child, request, signal, limitMs);
      } finally {
        running.delete(child);
        child.kill('SIGKILL');
      }
    },
    dispose: () => running.forEach((child) => child.kill('SIGKILL')),
  };
}
