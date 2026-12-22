import { expect, it, vi } from 'vitest';
import type { RenderRequest } from './render-request.js';

const port = vi.hoisted(() => ({ on: vi.fn(), postMessage: vi.fn() }));
vi.mock('node:worker_threads', () => ({ parentPort: port }));

it('answers each request with its graph', async () => {
  await import('./render-worker.js');
  const [event, receive] = port.on.mock.calls[0] as [string, (request: RenderRequest) => void];
  expect(event).toBe('message');
  receive({ dot: 'graph { a }', engine: 'dot' });
  receive({ dot: 'graph {', engine: 'dot' });
  expect(port.postMessage.mock.calls).toEqual([
    [{ svg: expect.stringContaining('<svg') }],
    [{ error: expect.objectContaining({ friendlyMessage: expect.any(String) }) }],
  ]);
});
