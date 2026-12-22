/** The browser script of a small site that bundles with esbuild, as an Eleventy site would. */
import { defineDotExplorer } from '../../src/element.js';

const log: unknown[] = Object.assign(globalThis, { events: [] as unknown[] }).events;
for (const type of ['ready', 'error']) {
  // These events do not bubble, but they can be caught on the way down.
  document.addEventListener(type, (event) => log.push([(event.target as Element).id, type, (event as CustomEvent).detail]), true);
}
defineDotExplorer({ createWorker: () => new Worker('/data/worker.js', { type: 'module' }) });
