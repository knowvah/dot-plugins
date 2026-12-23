// SPDX-License-Identifier: MIT
/**
 * The layout process's entry, bundled to `dist/layout-process.js`. A process, because running out of
 * memory in a worker thread of the extension host takes the whole host with it. Inside it, the layout
 * has a thread of its own: only a thread can have a large stack, and the main one stays free to notice
 * that the extension host is gone.
 */
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { layOut, type LayoutReply, type LayoutRequest } from './layout-request.js';

/**
 * Some engines call themselves once per node along a path. The usual stack of 1 MB ends near 20,000 nodes.
 * Only what is used takes memory, so this is as large as threads can have on every system.
 */
const STACK_MB = 2048;
/** About the most VS Code's runtime allows. Node elsewhere, as in remote sessions, may default to less. */
const MEMORY_MB = 4096;
const HOST_CHECK_MS = 1000;

function startThread(): Worker {
  const thread = new Worker(__filename, {
    resourceLimits: { stackSizeMb: STACK_MB, maxOldGenerationSizeMb: MEMORY_MB },
  });
  thread.on('message', (reply: LayoutReply) => process.send!(reply));
  // Uncaught, so the process ends and prints the reason, which the host looks for.
  thread.on('error', (error) => {
    throw error;
  });
  return thread;
}

/** Ends this process if the extension host is gone, such as after a crash. A signal of 0 only checks. */
function watchHost(host: number): void {
  setInterval(() => {
    try {
      process.kill(host, 0);
    } catch {
      process.exit();
    }
  }, HOST_CHECK_MS);
}

if (isMainThread) {
  watchHost(process.ppid);
  const thread = startThread();
  // The host ends the process once it has the reply.
  process.once('message', (request: LayoutRequest) => thread.postMessage(request));
} else {
  parentPort!.once('message', (request: LayoutRequest) => parentPort!.postMessage(layOut(request)));
}
