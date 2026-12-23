import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LayoutRequest } from './layout-request.js';

const HOST = 4321;
const REQUEST: LayoutRequest = { source: new TextEncoder().encode('graph { a }'), engine: 'dot' };

/** Which thread the module runs in, and the messages between the two. */
const threads = vi.hoisted(() => ({
  isMainThread: true,
  parentPort: { once: vi.fn(), postMessage: vi.fn() },
  started: [] as { options: unknown; on: ReturnType<typeof vi.fn>; postMessage: ReturnType<typeof vi.fn> }[],
}));
vi.mock('node:worker_threads', () => ({
  get isMainThread() { return threads.isMainThread; },
  parentPort: threads.parentPort,
  Worker: class {
    on = vi.fn();
    postMessage = vi.fn();
    constructor(_: string, readonly options: unknown) { threads.started.push(this); }
  },
}));

const fakeProcess = { once: vi.fn(), send: vi.fn(), kill: vi.fn(), exit: vi.fn(), ppid: HOST };
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubGlobal('process', Object.assign(Object.create(process), fakeProcess));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('passes the request to a thread with a large stack, and its reply back', async () => {
  threads.isMainThread = true;
  await import('./layout-process.js');
  const [thread] = threads.started;
  expect(thread!.options).toEqual({ resourceLimits: { stackSizeMb: 2048, maxOldGenerationSizeMb: 4096 } });
  const [event, receive] = fakeProcess.once.mock.calls[0]!;
  expect(event).toBe('message');
  receive(REQUEST);
  expect(thread!.postMessage).toHaveBeenCalledWith(REQUEST);
  const listeners = Object.fromEntries(thread!.on.mock.calls);
  listeners.message({ error: 'bad graph' });
  expect(fakeProcess.send).toHaveBeenCalledWith({ error: 'bad graph' });
  expect(() => listeners.error(new Error('ERR_WORKER_OUT_OF_MEMORY'))).toThrow('ERR_WORKER_OUT_OF_MEMORY');

  vi.advanceTimersByTime(1000);
  expect(fakeProcess.kill).toHaveBeenCalledWith(HOST, 0);
  expect(fakeProcess.exit).not.toHaveBeenCalled();
  fakeProcess.kill.mockImplementation(() => { throw new Error('ESRCH'); });
  vi.advanceTimersByTime(1000);
  expect(fakeProcess.exit).toHaveBeenCalledTimes(1);
});

it('lays the graph out in the thread', async () => {
  threads.isMainThread = false;
  await import('./layout-process.js');
  const [, receive] = threads.parentPort.once.mock.calls[0]!;
  receive(REQUEST);
  expect(new TextDecoder().decode(threads.parentPort.postMessage.mock.calls[0]![0].source)).toContain('pos="');
});
