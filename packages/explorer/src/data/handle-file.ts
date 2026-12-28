import { agseterrf, isGvError, parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { createFisheye } from '@knowvah/dot-engine/topfish';
import type { OpenFile } from './answer.js';
import { createColumns } from './columns.js';
import { extract } from './extract.js';
import { createFocus, focusSource } from './focus.js';
import { readImages } from './images.js';
import type { FinalReply, LoadStep } from './protocol.js';
import { buildEdgeIndex, buildNodeIndex } from './spatial.js';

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

export interface Handled {
  reply: FinalReply;
  /** Only with a `ready` reply. Stays in the worker, to answer questions. */
  file?: OpenFile;
}

/** Reads a file. The parsed graph is local, so it is dropped on return. */
export function handleFile(bytes: ArrayBuffer, onProgress: (step: LoadStep) => void): Handled {
  try {
    onProgress('parsing');
    const reader = readGraph(parseQuietly(bytes));
    onProgress('preparing');
    const { scene, positioned } = extract(reader, readImages(reader));
    if (positioned < scene.nodeCount) {
      return { reply: { type: 'needs-layout', nodes: scene.nodeCount, positioned } };
    }
    const [index, edgeIndex] = [buildNodeIndex(scene), buildEdgeIndex(scene)];
    const file = { columns: createColumns(reader), focus: createFocus(focusSource(scene), createFisheye) };
    return { reply: { type: 'ready', scene, index, edgeIndex }, file };
  } catch (error) {
    return { reply: errorReply(error) };
  }
}
