import { handleFile } from './handle-file.js';
import type { WorkerReply } from './protocol.js';

/** The DOM library types `self` as a window; this is the worker's own view. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<ArrayBuffer>) => void) | null;
  postMessage(message: WorkerReply, transfer: ArrayBufferLike[]): void;
}
const scope = self as unknown as WorkerScope;

function buffersOf(reply: WorkerReply): ArrayBufferLike[] {
  if (reply.type !== 'ready') return [];
  const { positions, edges, labels } = reply.scene;
  return [positions.buffer, edges.buffer, labels.offsets.buffer, ...(reply.index ? [reply.index] : [])];
}

scope.onmessage = ({ data }) => {
  const reply = handleFile(data, (step) => scope.postMessage({ type: 'progress', step }, []));
  scope.postMessage(reply, buffersOf(reply));
};
