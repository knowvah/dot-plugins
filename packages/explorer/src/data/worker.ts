import { answer } from './answer.js';
import type { GraphColumns } from './columns.js';
import { handleFile } from './handle-file.js';
import type { WorkerReply, WorkerRequest } from './protocol.js';

/** The DOM library types `self` as a window; this is the worker's own view. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerReply, transfer: ArrayBufferLike[]): void;
}
const scope = self as unknown as WorkerScope;

function buffersOf(reply: WorkerReply): ArrayBufferLike[] {
  if (reply.type !== 'ready') return [];
  const { positions, edges, labels, geometry } = reply.scene;
  const { sizes, outlines, curves, curveStarts } = geometry;
  const indexes = [reply.index, reply.edgeIndex].filter((index) => index !== null);
  const arrays = [positions, edges, labels.offsets, sizes, outlines, curves, curveStarts];
  return [...arrays.map(({ buffer }) => buffer), ...indexes];
}

let columns: GraphColumns | undefined;

scope.onmessage = ({ data }) => {
  if (data.type === 'open') {
    const { reply, columns: kept } = handleFile(data.bytes, (step) => scope.postMessage({ type: 'progress', step }, []));
    columns = kept;
    scope.postMessage(reply, buffersOf(reply));
  } else {
    // The page asks only after a `ready` reply, which comes with columns.
    scope.postMessage({ type: 'answer', id: data.id, answer: answer(columns!, data.query) }, []);
  }
};
