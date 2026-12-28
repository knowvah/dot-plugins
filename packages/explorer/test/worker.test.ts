import { beforeEach, expect, it, vi } from 'vitest';
import { dataUri, pngOf } from './helpers/images.js';
import type { WorkerReply, WorkerRequest } from '../src/data/protocol.js';

/** Stands in for the worker's own global. */
const scope = {
  onmessage: undefined as unknown as (event: { data: WorkerRequest }) => void,
  postMessage: vi.fn<(reply: WorkerReply, transfer: ArrayBuffer[]) => void>(),
};
const send = (data: WorkerRequest) => scope.onmessage({ data });
const open = (source: string) => send({ type: 'open', bytes: new TextEncoder().encode(source).buffer });

beforeEach(async () => {
  vi.resetModules();
  scope.postMessage.mockClear();
  vi.stubGlobal('self', scope);
  await import('../src/data/worker.js');
  return () => vi.unstubAllGlobals();
});

it('opens a file, gives its buffers away, then answers questions about it', () => {
  open('graph { a [pos="0,0"]; b [pos="1,1"]; a -- b }');
  const [parsing, preparing, [ready, transfer]] = scope.postMessage.mock.calls as [unknown, unknown, [WorkerReply, unknown[]]];
  expect([parsing, preparing]).toEqual([
    [{ type: 'progress', step: 'parsing' }, []], [{ type: 'progress', step: 'preparing' }, []],
  ]);
  if (ready.type !== 'ready') throw new Error(`Unexpected reply: ${ready.type}`);
  const { positions, edges, labels, geometry } = ready.scene;
  const { sizes, outlines, nodeFills, nodeLines, curves, curveStarts, edgeLines } = geometry;
  const arrays = [positions, edges, labels.offsets, sizes, outlines, nodeFills, nodeLines, curves, curveStarts, edgeLines];
  expect(transfer).toEqual([...arrays.map(({ buffer }) => buffer), ready.index, ready.edgeIndex]);

  send({ type: 'ask', id: 7, query: { type: 'search', text: 'b' } });
  expect(scope.postMessage).toHaveBeenLastCalledWith(
    { type: 'answer', id: 7, answer: { nodes: Uint32Array.of(1), names: ['b'] } }, []);

  // The scene has been given away, but the worker can still work on the graph.
  send({ type: 'ask', id: 8, query: { type: 'focus', node: 1 } });
  const [reply, given] = scope.postMessage.mock.lastCall!;
  expect([given, reply]).toEqual([[], { type: 'answer', id: 8, answer: expect.objectContaining({ origin: { x: 0.5, y: 0.5 } }) }]);
});

it('gives nothing away with an error, or for the missing indexes of an empty graph', () => {
  open('graph {');
  expect(scope.postMessage.mock.lastCall).toEqual([expect.objectContaining({ type: 'error' }), []]);
  open('graph {}');
  expect(scope.postMessage.mock.lastCall![1]).toHaveLength(10);
});

it('gives the data of images away too', () => {
  open(`graph { graph [_image_0_="${dataUri('image/png', pngOf(2, 2, [0, 0, 0, 255]))}"]; a [pos="0,0"] }`);
  const [ready, transfer] = scope.postMessage.mock.lastCall! as [WorkerReply, unknown[]];
  if (ready.type !== 'ready') throw new Error(`Unexpected reply: ${ready.type}`);
  expect(transfer).toContain(ready.scene.geometry.images.get('_image_0_')!.bytes.buffer);
});
