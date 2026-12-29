// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { FromPreview, ThemeColors, ToPreview } from '../protocol.js';
import { startPage, type RenderWorker } from './page.js';
import { handleRenderRequest, type RenderRequest, type RenderResult } from './render-request.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg"><g id="drawn"></g></svg>';
const COLORS: ThemeColors = {
  foreground: '#bbbbbb',
  background: '#2b2b2b',
  error: '#ff5555',
  errorBackground: 'rgba(255,85,85,.1)',
  errorBorder: '#aa3333',
  fontFamily: '"JetBrains Mono", monospace',
};

class FakeWorker implements RenderWorker {
  onmessage: RenderWorker['onmessage'] = null;
  onerror: RenderWorker['onerror'] = null;
  request: RenderRequest | undefined;
  ended = false;
  postMessage(request: RenderRequest): void {
    this.request = request;
  }
  terminate(): void {
    this.ended = true;
  }
  answer(data: RenderResult): void {
    this.onmessage?.call(this as never, { data } as MessageEvent<RenderResult>);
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

let sent: FromPreview[];
let workers: FakeWorker[];
let timers: Timer[];
/** One entry for each text asked for, with the functions that end the wait. */
let fetches: { url: string; arrive(text: string): void; fail(): void }[];
let stage: HTMLElement;
let receive: (message: ToPreview) => void;

const render = (id: number, more: Partial<Extract<ToPreview, { type: 'render' }>> = {}): void =>
  receive({ type: 'render', id, engine: 'dot', useCurrentColor: false, timeoutMs: 60_000, ...more });

/** Lets the page go on after a text arrived. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function renderAndFetch(id: number, text: string, more: Partial<Extract<ToPreview, { type: 'render' }>> = {}): Promise<FakeWorker> {
  render(id, more);
  fetches.at(-1)!.arrive(text);
  await settle();
  return workers.at(-1)!;
}

beforeEach(() => {
  [sent, workers, timers, fetches] = [[], [], [], []];
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = '<div id="stage"></div>';
  stage = document.getElementById('stage')!;
  receive = startPage({
    stage,
    root: document.documentElement,
    post: (message) => sent.push(message),
    fetchText: (url) => new Promise((resolve, reject) => fetches.push({ url, arrive: resolve, fail: () => reject(new Error('gone')) })),
    createWorker: () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker;
    },
    startTimer: (run, ms) => {
      const timer = { run, ms, stopped: false };
      timers.push(timer);
      return () => {
        timer.stopped = true;
      };
    },
  });
});

describe('a render', () => {
  it('fetches the text of its id and gives it to a worker with the engine and the colour setting', async () => {
    const worker = await renderAndFetch(7, 'digraph { a }', { engine: 'neato', useCurrentColor: true });

    expect(fetches.map(({ url }) => url)).toEqual(['/source?id=7']);
    expect(worker.request).toEqual({ dot: 'digraph { a }', engine: 'neato', useCurrentColor: true });
  });

  it('shows the drawing and reports it', async () => {
    const worker = await renderAndFetch(1, 'digraph { a }');

    worker.answer({ svg: SVG });

    expect(stage.querySelector('svg #drawn')).not.toBeNull();
    expect(sent).toEqual([{ type: 'rendered', id: 1, ok: true, timedOut: false }]);
    expect(worker.ended).toBe(true);
    expect(timers[0]!.stopped).toBe(true);
  });

  it('shows the engine\'s message with line and column for a syntax error', async () => {
    const worker = await renderAndFetch(1, 'digraph {\n a ->\n');

    worker.answer(handleRenderRequest(worker.request!));

    const box = stage.querySelector('.error[role="alert"]')!;
    expect(box.textContent).toMatch(/\S.* \(line \d+, column \d+\)$/);
    expect(stage.querySelector('svg')).toBeNull();
    expect(sent).toEqual([{ type: 'rendered', id: 1, ok: false, timedOut: false }]);
  });

  it('shows an error without a place as its message alone', async () => {
    const worker = await renderAndFetch(1, 'graph {}');

    worker.answer({ error: { friendlyMessage: 'No such engine.' } });

    expect(stage.querySelector('.error')!.textContent).toBe('No such engine.');
  });

  it('says the graph failed to render when the worker gives no reason', async () => {
    const worker = await renderAndFetch(1, 'graph {}');

    worker.answer({});

    expect(stage.querySelector('.error')!.textContent).toBe('Failed to render graph.');
    expect(sent).toEqual([{ type: 'rendered', id: 1, ok: false, timedOut: false }]);
  });

  it('shows an error as text, never as markup', async () => {
    const worker = await renderAndFetch(1, 'graph {}');

    worker.answer({ error: { friendlyMessage: '<img src=x onerror=alert(1)>' } });

    expect(stage.querySelector('img')).toBeNull();
    expect(stage.querySelector('.error')!.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('shows what a worker that broke says', async () => {
    const worker = await renderAndFetch(1, 'graph {}');

    worker.fail('Uncaught RangeError: out of memory');

    expect(stage.querySelector('.error')!.textContent).toBe('Uncaught RangeError: out of memory');
    expect(sent).toEqual([{ type: 'rendered', id: 1, ok: false, timedOut: false }]);
    expect(worker.ended).toBe(true);
  });

  it('keeps the last drawing on screen while the next one is made', async () => {
    (await renderAndFetch(1, 'graph { a }')).answer({ svg: SVG });

    await renderAndFetch(2, 'graph { a b }');

    expect(stage.querySelector('svg #drawn')).not.toBeNull();
  });
});

describe('a render that takes too long', () => {
  it('is ended at the timeout, says so and reports it', async () => {
    const worker = await renderAndFetch(3, 'graph {}', { timeoutMs: 1500 });
    expect(timers.map(({ ms }) => ms)).toEqual([1500]);

    timers[0]!.run();

    expect(worker.ended).toBe(true);
    expect(stage.querySelector('.error[role="alert"]')!.textContent).toBe('Render timed out after 1500 ms.');
    expect(sent).toEqual([{ type: 'rendered', id: 3, ok: false, timedOut: true }]);
  });

  it('ignores an answer that comes after the timeout', async () => {
    const worker = await renderAndFetch(3, 'graph {}', { timeoutMs: 1500 });
    timers[0]!.run();

    worker.answer({ svg: SVG });

    expect(stage.querySelector('svg')).toBeNull();
    expect(sent).toHaveLength(1);
  });
});

describe('a newer render', () => {
  it('ends the running worker, and only the newer one is shown and reported', async () => {
    const first = await renderAndFetch(1, 'graph { old }');
    const second = await renderAndFetch(2, 'graph { new }');
    expect(first.ended).toBe(true);
    expect(timers[0]!.stopped).toBe(true);

    first.answer({ svg: '<svg><g id="stale"></g></svg>' });
    second.answer({ svg: SVG });

    expect(stage.querySelector('#stale')).toBeNull();
    expect(stage.querySelector('#drawn')).not.toBeNull();
    expect(sent).toEqual([{ type: 'rendered', id: 2, ok: true, timedOut: false }]);
  });

  it('drops a text that arrives for an older render, and starts no worker for it', async () => {
    render(1);
    render(2);

    fetches[0]!.arrive('graph { old }');
    await settle();
    expect(workers).toHaveLength(0);

    fetches[1]!.arrive('graph { new }');
    await settle();
    expect(workers.map(({ request }) => request?.dot)).toEqual(['graph { new }']);
  });

  it('is not disturbed by the older render\'s timer', async () => {
    await renderAndFetch(1, 'graph { old }');
    const second = await renderAndFetch(2, 'graph { new }');

    timers[0]!.run();

    expect(second.ended).toBe(false);
    expect(sent).toEqual([]);
  });
});

describe('a text that cannot be fetched', () => {
  it('is reported as a failed render when it is still the newest', async () => {
    render(4);

    fetches[0]!.fail();
    await settle();

    expect(stage.querySelector('.error')!.textContent).toBe('Failed to render graph.');
    expect(sent).toEqual([{ type: 'rendered', id: 4, ok: false, timedOut: false }]);
    expect(workers).toHaveLength(0);
  });

  it('is dropped when a newer render has come', async () => {
    render(4);
    render(5);

    fetches[0]!.fail();
    await settle();

    expect(stage.querySelector('.error')).toBeNull();
    expect(sent).toEqual([]);
  });
});

describe('the theme', () => {
  it('sets the colours as CSS variables and renders nothing again', () => {
    receive({ type: 'theme', colors: COLORS });

    const { style } = document.documentElement;
    expect(style.getPropertyValue('--dot-foreground')).toBe('#bbbbbb');
    expect(style.getPropertyValue('--dot-background')).toBe('#2b2b2b');
    expect(style.getPropertyValue('--dot-error')).toBe('#ff5555');
    expect(style.getPropertyValue('--dot-error-background')).toBe('rgba(255,85,85,.1)');
    expect(style.getPropertyValue('--dot-error-border')).toBe('#aa3333');
    expect(style.getPropertyValue('--dot-font-family')).toBe('"JetBrains Mono", monospace');
    expect(fetches).toEqual([]);
    expect(workers).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('leaves the drawing on screen', async () => {
    (await renderAndFetch(1, 'graph { a }')).answer({ svg: SVG });

    receive({ type: 'theme', colors: COLORS });

    expect(stage.querySelector('svg #drawn')).not.toBeNull();
  });
});
