import { describe, expect, it, vi } from 'vitest';
import { createDataClient } from '../src/data/client.js';
import type { FocusedGraph } from '../src/data/focus.js';
import { sceneOf } from './helpers/scenes.js';
import type { FinalReply, LoadStep } from '../src/data/protocol.js';
import { FakeWorker, fakeWorkers } from './helpers/fake-worker.js';

const NEEDS_LAYOUT: FinalReply = { type: 'needs-layout', nodes: 2, positioned: 1 };
const ignore = () => {};

const READY: FinalReply = {
  type: 'ready', index: null, edgeIndex: null, scene: sceneOf('graph {}'),
};

function setUp() {
  const workers = fakeWorkers();
  const onError = vi.fn();
  return { workers: workers.all, client: createDataClient(workers.create, onError), onError };
}

it('transfers the file, passes on progress and ends the worker if there is nothing to show', async () => {
  const { workers, client } = setUp();
  const bytes = new ArrayBuffer(4);
  const steps: LoadStep[] = [];
  const result = client.load(bytes, (step) => steps.push(step));
  expect(workers[0]!.received).toEqual([{ message: { type: 'open', bytes }, transfer: [bytes] }]);
  workers[0]!.reply({ type: 'progress', step: 'parsing' });
  workers[0]!.reply({ type: 'progress', step: 'preparing' });
  expect(workers[0]!.terminated).toBe(false);
  workers[0]!.reply(NEEDS_LAYOUT);
  expect(await result).toEqual(NEEDS_LAYOUT);
  expect(steps).toEqual(['parsing', 'preparing']);
  expect(workers[0]!.terminated).toBe(true);
});

it('closes at once and ignores what the old worker says later', async () => {
  const { workers, client } = setUp();
  const onProgress = vi.fn();
  const result = client.load(new ArrayBuffer(1), onProgress);
  client.close();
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
  }, ignore);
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
  const client = createDataClient(() => worker as unknown as Worker, ignore);
  expect(await client.load(new ArrayBuffer(1), ignore)).toEqual({ type: 'error', message: 'The buffer is detached' });
  expect(worker.terminated).toBe(true);
});

it('does nothing when closed with nothing loading', async () => {
  const { workers, client } = setUp();
  client.close();
  expect(workers).toEqual([]);
  const result = client.load(new ArrayBuffer(1), ignore);
  workers[0]!.reply(NEEDS_LAYOUT);
  await result;
  client.close();
  expect(await result).toEqual(NEEDS_LAYOUT);
});

describe('an open file', () => {
  const FOUND = { nodes: Uint32Array.of(1), names: ['b'] };
  const DETAILS = { names: ['b'], attributes: [] };

  async function openFile() {
    const all = setUp();
    const loading = all.client.load(new ArrayBuffer(1), ignore);
    const worker = all.workers[0]!;
    worker.reply(READY);
    expect(await loading).toBe(READY);
    const asked = () => worker.received.slice(1).map(({ message }) => message as { id: number; query: unknown });
    return { ...all, worker, asked };
  }

  it('keeps its worker, which answers searches and details in any order', async () => {
    const { client, worker, asked } = await openFile();
    expect(worker.terminated).toBe(false);
    const found = client.search('b');
    const details = client.details({ kind: 'node', index: 1, nodes: [1] });
    await vi.waitFor(() => expect(asked()).toHaveLength(2));
    expect(asked().map(({ query }) => query)).toEqual([
      { type: 'search', text: 'b' }, { type: 'details', kind: 'node', index: 1, nodes: [1] },
    ]);
    worker.reply({ type: 'answer', id: asked()[1]!.id, answer: DETAILS });
    worker.reply({ type: 'answer', id: asked()[0]!.id, answer: FOUND });
    expect([await found, await details]).toEqual([FOUND, DETAILS]);
  });

  it('asks for a focus, and drops the answer to an older one', async () => {
    const { client, worker, asked } = await openFile();
    const [older, newer] = [client.focus(4), client.focus(5, 2)];
    await vi.waitFor(() => expect(asked()).toHaveLength(2));
    expect(asked().map(({ query }) => query)).toEqual([{ type: 'focus', node: 4, from: undefined }, { type: 'focus', node: 5, from: 2 }]);
    const answer = {} as FocusedGraph;
    worker.reply({ type: 'answer', id: asked()[1]!.id, answer });
    expect(await older).toBeUndefined();
    expect(await newer).toBe(answer);
  });

  it('asks for drawings', async () => {
    const { client, worker, asked } = await openFile();
    const query = { nodes: Uint32Array.of(1), edges: new Uint32Array() };
    const drawings = client.drawings(query);
    await vi.waitFor(() => expect(asked()).toHaveLength(1));
    expect(asked()[0]!.query).toEqual({ type: 'drawings', ...query });
    const answer = { nodes: [['e 0 0 1 1']], edges: [] };
    worker.reply({ type: 'answer', id: asked()[0]!.id, answer });
    expect(await drawings).toBe(answer);
  });

  it('drops an older search for a newer one, and ignores its late answer', async () => {
    const { client, worker, asked } = await openFile();
    const older = client.search('a');
    const newer = client.search('b');
    expect(await older).toBeUndefined();
    worker.reply({ type: 'answer', id: asked()[0]!.id, answer: { nodes: new Uint32Array(), names: [] } });
    worker.reply({ type: 'answer', id: asked()[1]!.id, answer: FOUND });
    expect(await newer).toBe(FOUND);
  });

  it('ends its worker and its questions when closed', async () => {
    const { client, worker, onError } = await openFile();
    const found = client.search('a');
    client.close();
    expect(worker.terminated).toBe(true);
    expect(await found).toBeUndefined();
    expect(await client.search('a')).toBeUndefined();
    expect(await client.details({ kind: 'edge', index: 0, nodes: [0, 1] })).toBeUndefined();
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports a worker that stops later, and answers nothing after that', async () => {
    const { client, worker, onError } = await openFile();
    const found = client.search('a');
    worker.onerror!({ message: 'Out of memory' });
    expect(await found).toBeUndefined();
    expect(onError.mock.calls).toEqual([[new Error('The data worker stopped: Out of memory')]]);
    expect(worker.terminated).toBe(true);
    expect(await client.search('a')).toBeUndefined();
  });
});
