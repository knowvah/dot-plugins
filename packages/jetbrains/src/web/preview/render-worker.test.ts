import { afterEach, expect, it, vi } from 'vitest';
import type { RenderRequest } from './render-request.js';

afterEach(() => vi.unstubAllGlobals());

it('answers each request with its graph or its error', async () => {
  const listen = vi.fn();
  const postMessage = vi.fn();
  vi.stubGlobal('addEventListener', listen);
  vi.stubGlobal('postMessage', postMessage);

  await import('./render-worker.js');
  const [event, receive] = listen.mock.calls[0] as [string, (event: { data: RenderRequest }) => void];
  receive({ data: { dot: 'graph { a }', engine: 'dot', useCurrentColor: false } });
  receive({ data: { dot: 'graph {', engine: 'dot', useCurrentColor: false } });

  expect(event).toBe('message');
  expect(postMessage.mock.calls).toEqual([
    [{ svg: expect.stringContaining('<svg') }],
    [{ error: expect.objectContaining({ friendlyMessage: expect.any(String) }) }],
  ]);
});
