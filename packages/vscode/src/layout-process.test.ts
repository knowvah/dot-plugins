import { afterEach, expect, it, vi } from 'vitest';
import type { LayoutRequest } from './layout-request.js';

const threads = vi.hoisted(() => [] as { code: string; options: unknown; unref: ReturnType<typeof vi.fn> }[]);
vi.mock('node:worker_threads', () => ({
  Worker: class {
    unref = vi.fn();
    constructor(readonly code: string, readonly options: unknown) {
      threads.push(this);
    }
  },
}));
afterEach(() => void vi.restoreAllMocks());

it('answers one request, and watches the process that started it', async () => {
  const once = vi.spyOn(process, 'once').mockReturnThis();
  const send = vi.fn();
  vi.stubGlobal('process', Object.assign(Object.create(process), { once, send, ppid: 4321 }));
  try {
    await import('./layout-process.js');
    const [event, receive] = once.mock.calls[0] as unknown as [string, (request: LayoutRequest) => void];
    expect(event).toBe('message');
    receive({ source: new TextEncoder().encode('graph { a }'), engine: 'dot' });
  } finally {
    vi.unstubAllGlobals();
  }
  expect(new TextDecoder().decode(send.mock.calls[0]![0].source)).toContain('pos="');
  expect(threads).toHaveLength(1);
  expect(threads[0]!.code).toContain('process.kill(4321, 0)');
  expect(threads[0]!.options).toEqual({ eval: true });
});
