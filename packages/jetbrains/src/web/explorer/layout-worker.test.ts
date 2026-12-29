import { afterEach, expect, it, vi } from 'vitest';
import type { LayoutReply, LayoutRequest } from './layout-request.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('./layout-request.js');
  vi.resetModules();
});

it('answers a request with the laid-out graph, handed over and not copied, or with the error', async () => {
  const listen = vi.fn();
  const postMessage = vi.fn();
  vi.stubGlobal('addEventListener', listen);
  vi.stubGlobal('postMessage', postMessage);

  await import('./layout-worker.js');
  const [event, receive] = listen.mock.calls[0] as [string, (event: { data: LayoutRequest }) => void];
  receive({ data: { source: new TextEncoder().encode('graph { a -- b }'), engine: 'neato' } });
  receive({ data: { source: new TextEncoder().encode('graph {'), engine: 'dot' } });

  expect(event).toBe('message');
  const [[laidOut, options], failure] = postMessage.mock.calls as [[LayoutReply, StructuredSerializeOptions], [LayoutReply]];
  if (!('source' in laidOut)) throw new Error(laidOut.error);
  expect(new TextDecoder().decode(laidOut.source)).toContain('_draw_');
  // The whole buffer is the graph, so handing it over sends nothing else along.
  expect(laidOut.source.byteLength).toBe(laidOut.source.buffer.byteLength);
  expect(options).toEqual({ transfer: [laidOut.source.buffer] });
  expect(failure).toEqual([{ error: expect.stringMatching(/^Line 1, column \d+: /) }]);
});

it('copies a graph that the engine left inside a larger buffer, and hands over only the copy', async () => {
  const listen = vi.fn();
  const postMessage = vi.fn();
  vi.stubGlobal('addEventListener', listen);
  vi.stubGlobal('postMessage', postMessage);
  const large = new TextEncoder().encode('xxgraph { a }xx');
  vi.doMock('./layout-request.js', () => ({ layOut: () => ({ source: large.subarray(2, 13) }) }));

  await import('./layout-worker.js');
  const [, receive] = listen.mock.calls[0] as [string, (event: { data: LayoutRequest }) => void];
  receive({ data: { source: new Uint8Array(0), engine: 'dot' } });

  const [[reply, options]] = postMessage.mock.calls as [[{ source: Uint8Array }, StructuredSerializeOptions]];
  expect(new TextDecoder().decode(reply.source)).toBe('graph { a }');
  expect(reply.source.buffer.byteLength).toBe(11);
  expect(options).toEqual({ transfer: [reply.source.buffer] });
});
