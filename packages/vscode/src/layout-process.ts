// SPDX-License-Identifier: MIT
/**
 * The layout process's entry, bundled to `dist/layout-process.js`. A process and not a worker thread,
 * because a thread that runs out of memory takes the whole extension host with it.
 */
import { Worker } from 'node:worker_threads';
import { layOut, type LayoutRequest } from './layout-request.js';

/**
 * Ends this process if the extension host is gone, such as after a crash. In a thread, because a layout
 * keeps the main one busy for up to hours. A signal of 0 only checks that the process exists.
 */
const WATCHDOG = `
  setInterval(() => {
    try { process.kill(${process.ppid}, 0); } catch { process.kill(process.pid, 'SIGKILL'); }
  }, 1000);`;
new Worker(WATCHDOG, { eval: true }).unref();

process.once('message', (request: LayoutRequest) => {
  // The host ends the process once it has the reply.
  process.send!(layOut(request));
});
