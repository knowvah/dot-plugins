import { expect, it, vi } from 'vitest';
import { createDataClient } from '../src/data/client.js';
import type { FinalReply, LoadStep } from '../src/data/protocol.js';
import { FakeWorker, fakeWorkers } from './helpers/fake-worker.js';

const NEEDS_LAYOUT: FinalReply = { type: 'needs-layout', nodes: 2, positioned: 1 };
const ignore = () => {};

function setUp() {
  const workers = fakeWorkers();
  return { workers: workers.all, client: createDataClient(workers.create) };
}

it('transfers the file, passes on progress and ends the worker when done', async () => {
  const { workers, client } = setUp();
  const bytes = new ArrayBuffer(4);
  const steps: LoadStep[] = [];
  const result = client.load(bytes, (step) => steps.push(step));
  expect(workers[0]!.received).toEqual([{ message: bytes, transfer: [bytes] }]);
  workers[0]!.reply({ type: 'progress', step: 'parsing' });
  workers[0]!.reply({ type: 'progress', step: 'preparing' });
  expect(workers[0]!.terminated).toBe(false);
  workers[0]!.reply(NEEDS_LAYOUT);
  expect(await result).toEqual(NEEDS_LAYOUT);
  expect(steps).toEqual(['parsing', 'preparing']);
  expect(workers[0]!.terminated).toBe(true);
});

it('cancels at once and ignores what the old worker says later', async () => {
  const { workers, client } = setUp();
  const onProgress = vi.fn();
  const result = client.load(new ArrayBuffer(1), onProgress);
  client.cancel();
  expect(workers[0]!.terminated).toBe(true);
  workers[0]!.reply({ type: 'progress', step: 'parsing' });
  workers[0]!.reply(NEEDS_LAYOUT);
  expect(await result).toEqual({ type: 'cancelled' });
  expect(onProgress).not.toHaveBeenCalled();
});

it('replaces the first load with the second', async () => {
  const { workers, client } = setUp();
  const first = client.load(new ArrayBuffer(1), ignore);
  const second = client.load(new ArrayBuffer(1), ignore);
  expect(await first).toEqual({ type: 'cancelled' });
  workers[0]!.reply({ type: 'error', message: 'late' });
  expect(workers.map((worker) => worker.terminated)).toEqual([true, false]);
  workers[1]!.reply(NEEDS_LAYOUT);
  expect(await second).toEqual(NEEDS_LAYOUT);
});

it.each([
  ['a crash', (worker: FakeWorker) => worker.onerror!({ message: 'Out of memory' }), /Out of memory/],
  ['a crash without a message', (worker: FakeWorker) => worker.onerror!({ message: '' }), /could not be started/],
  ['an unreadable reply', (worker: FakeWorker) => worker.onmessageerror!(), /could not be read/],
])('reports %s, and the next load works', async (_, fail, message) => {
  const { workers, client } = setUp();
  const first = client.load(new ArrayBuffer(1), ignore);
  fail(workers[0]!);
  expect(await first).toEqual({ type: 'error', message: expect.stringMatching(message) });
  expect(workers[0]!.terminated).toBe(true);
  const second = client.load(new ArrayBuffer(1), ignore);
  workers[1]!.reply(NEEDS_LAYOUT);
  expect(await second).toEqual(NEEDS_LAYOUT);
});

it('reports a worker that cannot be created', async () => {
  const client = createDataClient(() => {
    throw new Error('Blocked by the content policy');
  });
  expect(await client.load(new ArrayBuffer(1), ignore)).toEqual({
    type: 'error',
    message: 'Blocked by the content policy',
  });
});

it('ends the worker if the file cannot be sent', async () => {
  const worker = new FakeWorker();
  worker.postMessage = () => {
    throw new DOMException('The buffer is detached', 'DataCloneError');
  };
  const client = createDataClient(() => worker as unknown as Worker);
  expect(await client.load(new ArrayBuffer(1), ignore)).toEqual({ type: 'error', message: 'The buffer is detached' });
  expect(worker.terminated).toBe(true);
});

it('does nothing when cancelled with nothing loading', async () => {
  const { workers, client } = setUp();
  client.cancel();
  expect(workers).toEqual([]);
  const result = client.load(new ArrayBuffer(1), ignore);
  workers[0]!.reply(NEEDS_LAYOUT);
  await result;
  client.cancel();
  expect(await result).toEqual(NEEDS_LAYOUT);
});
