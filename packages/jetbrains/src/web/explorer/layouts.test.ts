import { beforeEach, describe, expect, it } from 'vitest';
import type { LayoutReply, LayoutRequest } from './layout-request.js';
import { createLayouts, LAYOUT_LIMIT_MS, type Layouts, type LayoutWorker } from './layouts.js';

class FakeWorker implements LayoutWorker {
  onmessage: LayoutWorker['onmessage'] = null;
  onerror: LayoutWorker['onerror'] = null;
  request: LayoutRequest | undefined;
  transfer: Transferable[] | undefined;
  ended = false;
  postMessage(request: LayoutRequest, transfer: Transferable[]): void {
    this.request = request;
    this.transfer = transfer;
  }
  terminate(): void {
    this.ended = true;
  }
  answer(data: LayoutReply): void {
    this.onmessage?.call(this as never, { data } as MessageEvent<LayoutReply>);
  }
  fail(message: string): void {
    this.onerror?.call(this as never, { message } as ErrorEvent);
  }
}

interface Timer {
  run(): void;
  ms: number;
  stopped: boolean;
}

let workers: FakeWorker[];
let timers: Timer[];
let layouts: Layouts;

const request = (engine = 'neato'): LayoutRequest => ({ source: new TextEncoder().encode('graph { a -- b }'), engine });
const never = () => new AbortController().signal;

beforeEach(() => {
  [workers, timers] = [[], []];
  layouts = createLayouts({
    createWorker: () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
    startTimer: (run, ms) => {
      const timer = { run, ms, stopped: false };
      timers.push(timer);
      return () => (timer.stopped = true);
    },
  });
});

describe('a layout', () => {
  it('gives the graph back, laid out by a worker of its own that is then ended', async () => {
    const asked = request();
    const result = layouts.run(asked, never());
    const laidOut = new TextEncoder().encode('laid out');

    expect(workers[0]!.request).toBe(asked);
    workers[0]!.answer({ source: laidOut });

    expect(await result).toBe(laidOut);
    expect(workers[0]!.ended).toBe(true);
    expect(timers[0]!.stopped).toBe(true);
  });

  it('hands the source over to the worker, so the page holds no second copy', () => {
    const asked = request();
    void layouts.run(asked, never());

    expect(workers[0]!.transfer).toEqual([asked.source.buffer]);
  });

  it('copies a source that is part of a larger buffer, and hands over only that part', () => {
    const large = new TextEncoder().encode('xxgraph { a }xx');
    void layouts.run({ source: large.subarray(2, 13), engine: 'dot' }, never());

    const sent = workers[0]!.request!.source;
    expect(new TextDecoder().decode(sent)).toBe('graph { a }');
    expect(sent.buffer.byteLength).toBe(11);
    expect(workers[0]!.transfer).toEqual([sent.buffer]);
  });

  it("passes on the engine's own words when the graph cannot be laid out", async () => {
    const result = layouts.run(request(), never());
    workers[0]!.answer({ error: 'Line 1, column 2: bad graph' });

    await expect(result).rejects.toMatchObject({ problem: 'failed', message: 'Line 1, column 2: bad graph' });
    expect(workers[0]!.ended).toBe(true);
    expect(timers[0]!.stopped).toBe(true);
  });

  it('says so when the worker stops by itself', async () => {
    const result = layouts.run(request('fdp'), never());
    workers[0]!.fail('Uncaught RangeError: Maximum call stack size exceeded');

    await expect(result).rejects.toMatchObject({ problem: 'stopped unexpectedly', message: 'The fdp layout stopped unexpectedly.' });
    expect(workers[0]!.ended).toBe(true);
  });

  it('is given two hours, then ended', async () => {
    const result = layouts.run(request('sfdp'), never());

    expect(LAYOUT_LIMIT_MS).toBe(7_200_000);
    expect(timers[0]!.ms).toBe(7_200_000);
    expect(workers[0]!.ended).toBe(false);
    timers[0]!.run();

    await expect(result).rejects.toMatchObject({
      problem: 'out of time',
      message: 'The sfdp layout was stopped after 2 hours. Another engine may manage it: use Select Layout Engine.',
    });
    expect(workers[0]!.ended).toBe(true);
  });

  it('is ended when cancelled, and a late answer changes nothing', async () => {
    const controller = new AbortController();
    const result = layouts.run(request(), controller.signal);
    const worker = workers[0]!;

    controller.abort();

    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.ended).toBe(true);
    expect(timers[0]!.stopped).toBe(true);
    worker.answer({ source: new Uint8Array(1) });
    worker.fail('late');
  });

  it('starts no worker for a request that is already cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(layouts.run(request(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(workers).toEqual([]);
    expect(timers).toEqual([]);
  });

  it('runs one at a time: a new one ends the one before', async () => {
    const first = layouts.run(request('dot'), never());
    const second = layouts.run(request('circo'), never());

    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    expect(workers.map((worker) => worker.ended)).toEqual([true, false]);
    workers[1]!.answer({ source: new Uint8Array(3) });
    expect((await second).byteLength).toBe(3);
  });

  it('says so when the worker cannot be started', async () => {
    const broken = createLayouts({
      createWorker: () => {
        throw new Error('blocked by the content policy');
      },
      startTimer: () => () => {},
    });

    await expect(broken.run(request(), never())).rejects.toMatchObject({
      problem: 'stopped unexpectedly',
      message: 'The layout could not be run: blocked by the content policy',
    });
  });
});
