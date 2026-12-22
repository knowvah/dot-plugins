import { afterEach, expect, it, vi } from 'vitest';
import { handleFile } from '../src/data/handle-file.js';
import type { LoadStep } from '../src/data/protocol.js';
import { openIndex } from '../src/data/spatial.js';

function handle(source: string) {
  const steps: LoadStep[] = [];
  return { ...handleFile(new TextEncoder().encode(source).buffer, (step) => steps.push(step)), steps };
}

afterEach(() => void vi.restoreAllMocks());

it('replies with the scene and working indexes, and keeps the names', () => {
  const { reply, columns, steps } = handle('digraph { a [pos="0,0"]; b [pos="10,0"]; a -> b }');
  expect(steps).toEqual(['parsing', 'preparing']);
  if (reply.type !== 'ready') throw new Error(`Unexpected reply: ${reply.type}`);
  expect([reply.scene.nodeCount, reply.scene.edgeCount]).toEqual([2, 1]);
  expect(openIndex(reply.index).search(0, -1, 1, 1)).toEqual([1]);
  expect(openIndex(reply.edgeIndex).search(-0.1, -1, 0.1, 1)).toEqual([0]);
  expect(columns!.names.text).toBe('ab');
});

it('reports the exact line and column of a syntax error, without logging it', () => {
  const logs = (['log', 'warn', 'error'] as const).map((method) => vi.spyOn(console, method));
  const stderr = vi.spyOn(process.stderr, 'write');
  const { reply, steps } = handle('graph {\n  a -- b\n  c [label=];\n}\n');
  expect(reply).toEqual({ type: 'error', message: expect.stringMatching(/\w/), line: 3, column: 12 });
  expect(steps).toEqual(['parsing']);
  for (const log of [...logs, stderr]) expect(log).not.toHaveBeenCalled();
});

it('is ready with no index for an empty graph', () => {
  const { reply } = handle('graph {}');
  expect(reply).toMatchObject({ type: 'ready', index: null, edgeIndex: null, scene: { nodeCount: 0, edgeCount: 0 } });
});

it('asks for a layout, with exact counts, if any node has no position', () => {
  const positioned = ['a', 'b', 'c'].map((name, i) => `${name} [pos="${i},0"]`);
  const others = ['d', 'e', 'f', 'g', 'h', 'i', 'j'];
  const { reply, columns } = handle(`graph { ${[...positioned, ...others].join('; ')} }`);
  expect(reply).toEqual({ type: 'needs-layout', nodes: 10, positioned: 3 });
  expect(columns).toBeUndefined();
});

it('reports a failure that has no location by its message alone', () => {
  const { reply } = handleFile(new ArrayBuffer(0), () => {
    throw new RangeError('Out of memory');
  });
  expect(reply).toEqual({ type: 'error', message: 'Out of memory' });
  const { reply: odd } = handleFile(new ArrayBuffer(0), () => {
    throw 'just text';
  });
  expect(odd).toEqual({ type: 'error', message: 'just text' });
});
