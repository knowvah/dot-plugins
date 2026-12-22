import { agseterrf, isGvError, parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { createColumns, type GraphColumns } from './columns.js';
import { extract } from './extract.js';
import type { FinalReply, LoadStep } from './protocol.js';
import { buildEdgeIndex, buildIndex } from './spatial.js';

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
  columns?: GraphColumns;
}

/** Reads a file. The parsed graph is local, so it is dropped on return. */
export function handleFile(bytes: ArrayBuffer, onProgress: (step: LoadStep) => void): Handled {
  try {
    onProgress('parsing');
    const reader = readGraph(parseQuietly(bytes));
    onProgress('preparing');
    const { scene, positioned } = extract(reader);
    if (positioned < scene.nodeCount) {
      return { reply: { type: 'needs-layout', nodes: scene.nodeCount, positioned } };
    }
    const [index, edgeIndex] = [buildIndex(scene.positions), buildEdgeIndex(scene)];
    return { reply: { type: 'ready', scene, index, edgeIndex }, columns: createColumns(reader) };
  } catch (error) {
    return { reply: errorReply(error) };
  }
}
