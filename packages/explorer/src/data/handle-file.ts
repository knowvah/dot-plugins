import { agseterrf, isGvError, parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { extract } from './extract.js';
import type { FinalReply, LoadStep } from './protocol.js';
import { buildIndex } from './spatial.js';

/** The engine also prints its messages, which quote the file. Errors reach the page in the reply instead. */
function parseQuietly(bytes: ArrayBuffer) {
  const previous = agseterrf(() => {});
  try {
    return parse(new Uint8Array(bytes));
  } finally {
    agseterrf(previous);
  }
}

function errorReply(error: unknown): FinalReply {
  const message = error instanceof Error ? error.message : String(error);
  if (!isGvError(error) || !error.location) return { type: 'error', message };
  const { line, column } = error.location;
  return { type: 'error', message, line, column };
}

/** Everything the worker does with a file. The parsed graph is local, so it is dropped on return. */
export function handleFile(bytes: ArrayBuffer, onProgress: (step: LoadStep) => void): FinalReply {
  try {
    onProgress('parsing');
    const reader = readGraph(parseQuietly(bytes));
    onProgress('preparing');
    const { scene, positioned } = extract(reader);
    if (positioned < scene.nodeCount) return { type: 'needs-layout', nodes: scene.nodeCount, positioned };
    return { type: 'ready', scene, index: buildIndex(scene.positions) };
  } catch (error) {
    return errorReply(error);
  }
}
