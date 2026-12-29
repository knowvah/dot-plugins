// SPDX-License-Identifier: MIT
/**
 * The script of the layout worker: lays one graph out and posts it back. A worker of its own for each layout, so
 * that the page can end one that takes too long (`worker.terminate()`), and so that the page stays free meanwhile.
 * The build carries this script into `explorer.js` as text, and the page starts it from a `blob:` URL.
 */
import { layOut, type LayoutRequest } from './layout-request.js';

/** The bytes alone in a buffer of their own, which can then be handed over without anything else going along. */
function alone(bytes: Uint8Array): Uint8Array {
  return bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice();
}

addEventListener('message', ({ data }: MessageEvent<LayoutRequest>) => {
  const reply = layOut(data);
  if (!('source' in reply)) return postMessage(reply);
  const source = alone(reply.source);
  // The options form is the one a page and a worker both have.
  postMessage({ source }, { transfer: [source.buffer] });
});
