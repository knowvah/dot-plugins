// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DotExplorerElement, ErrorDetail } from '../src/element.js';
import type { ExplorerOptions, OpenResult } from '../src/types.js';
import { fakeObservers } from './helpers/fake-observer.js';

const SRC = '/graphs/network.gv';
const OTHER_SRC = '/graphs/other.gv';
const READY: OpenResult = { status: 'ready', nodes: 2, edges: 1 };

const { hasWebGL2, explorers, createExplorer } = vi.hoisted(() => {
  interface Opened {
    options: ExplorerOptions;
    bytes: ArrayBuffer;
    finish(result: OpenResult): void;
    disposed: boolean;
  }
  const explorers: Opened[] = [];
  return {
    explorers,
    hasWebGL2: vi.fn(() => true),
    createExplorer: vi.fn((_: HTMLElement, options: ExplorerOptions) => {
      const opened = { options, disposed: false } as Opened;
      return {
        open(bytes: ArrayBuffer) {
          explorers.push(Object.assign(opened, { bytes }));
          return new Promise<OpenResult>((resolve) => (opened.finish = resolve));
        },
        cancel: vi.fn(),
        dispose: () => void (opened.disposed = true),
      };
    }),
  };
});
vi.mock('../src/index.js', () => ({ createExplorer }));
vi.mock('../src/render/webgl.js', () => ({ hasWebGL2 }));

const { defineDotExplorer } = await import('../src/element.js');

const createWorker = vi.fn();
const fetchFile = vi.fn<typeof fetch>();
let observers: ReturnType<typeof fakeObservers>;
let element: DotExplorerElement;
const ready = vi.fn();
const failed = vi.fn();

beforeEach(() => {
  observers = fakeObservers();
  vi.stubGlobal('fetch', fetchFile.mockImplementation(async () => new Response('graph {}')));
  hasWebGL2.mockReturnValue(true);
  defineDotExplorer({ createWorker });
  element = document.createElement('dot-explorer');
  element.setAttribute('src', SRC);
  element.addEventListener('ready', (event) => ready((event as CustomEvent).detail));
  element.addEventListener('error', (event) => failed((event as unknown as CustomEvent<ErrorDetail>).detail));
  document.body.append(element);
});
afterEach(() => {
  element.remove();
  explorers.length = 0;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const part = (selector: string) => element.shadowRoot!.querySelector<HTMLElement>(selector)!;
const message = () => part('#status').textContent;
const showsGraph = () => part('div').classList.contains('ready');
/** Scrolls the element into view, and waits until the file has reached an explorer. */
async function load(count = 1) {
  observers.show(element);
  await vi.waitFor(() => expect(explorers).toHaveLength(count));
  return explorers.at(-1)!;
}
async function showGraph() {
  const explorer = await load();
  explorer.finish(READY);
  await vi.waitFor(() => expect(ready).toHaveBeenCalled());
  return explorer;
}

describe('loading', () => {
  it('waits until the element is near the screen, and loads once', async () => {
    observers.show(element, false);
    expect(fetchFile).not.toHaveBeenCalled();
    await load();
    observers.show(element);
    expect(fetchFile).toHaveBeenCalledTimes(1);
    expect(fetchFile.mock.calls[0]![0]).toBe(SRC);
  });

  it('keeps the content of the element until the graph is ready', async () => {
    const explorer = await load();
    expect([showsGraph(), message()]).toEqual([false, 'Loading the graph…']);
    explorer.finish(READY);
    await vi.waitFor(() => expect(ready.mock.calls).toEqual([[{ nodes: 2, edges: 1 }]]));
    expect([showsGraph(), message()]).toEqual([true, '']);
    expect(new TextDecoder().decode(explorer.bytes)).toBe('graph {}');
  });

  it('leaves the wheel to the page, and uses the worker it was given', async () => {
    const { options } = await load();
    expect(options.clickToActivate).toBe(true);
    expect(options.controls).toBe(true);
    options.createWorker('data');
    expect(createWorker).toHaveBeenCalledWith('data');
  });
});

describe('the on-screen controls', () => {
  it('can be left out by the page', async () => {
    element.setAttribute('controls', 'off');
    expect((await load()).options.controls).toBe(false);
  });
});

describe('the corner of the controls', () => {
  afterEach(() => localStorage.clear());

  it('is remembered for the next graph', async () => {
    const { options } = await load();
    expect(options.controlsCorner).toBeUndefined();
    options.onControlsMoved!('top-left');
    element.setAttribute('src', '/other.gv');
    await vi.waitFor(() => expect(explorers).toHaveLength(2));
    expect(explorers[1]!.options.controlsCorner).toBe('top-left');
  });

  it('is the usual one if what was kept makes no sense', async () => {
    localStorage.setItem('dot-explorer-controls', 'middle');
    expect((await load()).options.controlsCorner).toBeUndefined();
  });

  it('is the usual one if the browser keeps nothing', async () => {
    const blocked = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, clear: vi.fn() });
    const { options } = await load();
    expect(options.controlsCorner).toBeUndefined();
    expect(options.onControlsMoved!('top-left')).toBeUndefined();
  });
});

describe('failing', () => {
  const expectFailure = async (detail: ErrorDetail, text: string) => {
    await vi.waitFor(() => expect(failed.mock.calls).toEqual([[detail]]));
    expect([showsGraph(), message()]).toEqual([false, text]);
  };

  it('says so without a src', async () => {
    element.removeAttribute('src');
    observers.show(element);
    await expectFailure({ reason: 'no-src' }, 'No graph was given.');
  });

  it('downloads nothing without WebGL2', async () => {
    hasWebGL2.mockReturnValue(false);
    observers.show(element);
    await expectFailure(
      { reason: 'no-webgl' }, 'This graph cannot be drawn because WebGL2 is not available in this browser.',
    );
    expect(fetchFile).not.toHaveBeenCalled();
  });

  it.each([
    ['the server refuses', async () => new Response('', { status: 404 })],
    ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('reports a download when %s', async (_, answer) => {
    fetchFile.mockImplementation(answer);
    observers.show(element);
    await expectFailure({ reason: 'download' }, 'The graph could not be downloaded.');
  });

  it('reports a graph without positions', async () => {
    (await load()).finish({ status: 'needs-layout', nodes: 3, positioned: 0 });
    await expectFailure({ reason: 'needs-layout' }, 'This graph has no positions, so it cannot be shown.');
    expect(explorers[0]!.disposed).toBe(true);
  });

  it('reports where a file is wrong, but never what it says', async () => {
    (await load()).finish({ status: 'error', message: "unexpected 'secret'", line: 3, column: 7 });
    await expectFailure({ reason: 'failed', line: 3, column: 7 }, 'The graph could not be shown.');
  });

  it('reports a failure without a place', async () => {
    (await load()).finish({ status: 'error', message: 'The data worker could not be started.' });
    await expectFailure({ reason: 'failed' }, 'The graph could not be shown.');
  });

  it('brings the content back if the graph fails later, and reports it once', async () => {
    const { options } = await showGraph();
    options.onError!(new Error('lost'));
    options.onError!(new Error('lost again'));
    await expectFailure({ reason: 'failed' }, 'The graph could not be shown.');
    expect(explorers[0]!.disposed).toBe(true);
  });
});

describe('leaving and changing', () => {
  it('stops the download when the element is removed', async () => {
    fetchFile.mockImplementation((_, init) =>
      new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason))),
    );
    observers.show(element);
    const { signal } = fetchFile.mock.calls[0]![1]!;
    element.remove();
    expect(signal!.aborted).toBe(true);
    await vi.dynamicImportSettled();
    expect(createExplorer).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });

  it('ends the explorer when the element is removed, and says nothing about a late answer', async () => {
    const explorer = await load();
    element.remove();
    expect(explorer.disposed).toBe(true);
    explorer.finish(READY);
    await Promise.resolve();
    expect(ready).not.toHaveBeenCalled();
    expect(showsGraph()).toBe(false);
  });

  it('does not load after being removed before it was seen', () => {
    element.remove();
    observers.show(element);
    expect(fetchFile).not.toHaveBeenCalled();
  });

  it('loads again when it is put back', async () => {
    await showGraph();
    element.remove();
    document.body.append(element);
    expect(showsGraph()).toBe(false);
    await load(2);
  });

  it('opens another file when src changes, but only once it has been seen', async () => {
    element.setAttribute('src', OTHER_SRC);
    expect(fetchFile).not.toHaveBeenCalled();
    const first = await showGraph();
    element.setAttribute('src', SRC);
    await vi.waitFor(() => expect(explorers).toHaveLength(2));
    expect(first.disposed).toBe(true);
    expect(fetchFile.mock.calls.map(([src]) => src)).toEqual([OTHER_SRC, SRC]);
    element.setAttribute('src', SRC);
    expect(fetchFile).toHaveBeenCalledTimes(2);
  });
});

describe('keys', () => {
  const onPage = vi.fn();
  const press = (from: HTMLElement, key: string, init: KeyboardEventInit = {}) => {
    document.body.addEventListener('keydown', onPage, { once: true });
    from.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...init }));
    document.body.removeEventListener('keydown', onPage);
  };

  it('do not reach the page when typed in the search box or used by the explorer', () => {
    const input = document.createElement('input');
    const stage = document.createElement('div');
    part('#viewer').append(input, stage);
    press(input, '/');
    stage.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
    press(stage, '/');
    expect(onPage).not.toHaveBeenCalled();
    press(stage, 'k');
    press(input, 'k', { ctrlKey: true });
    press(input, 'k', { metaKey: true });
    expect(onPage).toHaveBeenCalledTimes(3);
  });
});

describe('defining', () => {
  it('can be repeated, and under other names with other workers', async () => {
    const otherWorker = vi.fn();
    defineDotExplorer();
    defineDotExplorer({ tag: 'my-graph', createWorker: otherWorker });
    const other = document.createElement('my-graph');
    other.setAttribute('src', SRC);
    document.body.append(other);
    observers.show(other);
    await vi.waitFor(() => expect(explorers).toHaveLength(1));
    explorers[0]!.options.createWorker('data');
    expect(otherWorker).toHaveBeenCalledTimes(1);
    expect(createWorker).not.toHaveBeenCalled();
    other.remove();
  });

  it('starts the worker that ships with the package by default', async () => {
    const Worker = vi.fn();
    vi.stubGlobal('Worker', Worker);
    defineDotExplorer({ tag: 'default-graph' });
    const { createWorker: byDefault } = customElements.get('default-graph') as typeof DotExplorerElement;
    byDefault('data');
    const [url, options] = Worker.mock.calls[0]!;
    expect(String(url)).toMatch(/\/data\/worker\.[jt]s\b/);
    expect(options).toEqual({ type: 'module' });
  });
});
