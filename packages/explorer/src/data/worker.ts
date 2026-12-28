import { answer, type OpenFile } from './answer.js';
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
  const indexes = [reply.index, reply.edgeIndex].filter((index) => index !== null);
  const arrays = [positions, edges, labels.offsets, ...Object.values(geometry).filter(ArrayBuffer.isView)];
  const images = [...geometry.images.values()].map(({ bytes }) => bytes);
  return [...[...arrays, ...images].map(({ buffer }) => buffer), ...indexes];
}

let file: OpenFile | undefined;

scope.onmessage = ({ data }) => {
  if (data.type === 'open') {
    const { reply, file: kept } = handleFile(data.bytes, (step) => scope.postMessage({ type: 'progress', step }, []));
    file = kept;
    scope.postMessage(reply, buffersOf(reply));
  } else {
    // The page asks only after a `ready` reply, which comes with a file.
    // Answers are copied, not given away: the worker keeps the last focus.
    scope.postMessage({ type: 'answer', id: data.id, answer: answer(file!, data.query) }, []);
  }
};
