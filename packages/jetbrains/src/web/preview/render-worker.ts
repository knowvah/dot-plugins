// SPDX-License-Identifier: MIT
/**
 * The script of the render worker: draws one DOT text and posts the result back. It runs in a worker so that the
 * page can end a graph that does not finish (`worker.terminate()`); a loop on the page's own thread could not be
 * stopped. The build carries this script into `preview.js` as text, and the page starts it from a `blob:` URL.
 */
import { handleRenderRequest, type RenderRequest } from './render-request.js';

addEventListener('message', ({ data }: MessageEvent<RenderRequest>) => {
  postMessage(handleRenderRequest(data));
});
