// @vitest-environment jsdom
// As `packages/vscode/src/webview/page.test.ts`, with the file fetched and the layout run in the page.
import type { ExplorerOptions, OpenOptions, OpenResult } from '@knowvah/dot-explorer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromExplorer, ThemeColors, ToExplorer } from '../protocol.js';
import type { LayoutRequest } from './layout-request.js';
import { LayoutError } from './layouts.js';
import { startPage } from './page.js';

const READY: OpenResult = { status: 'ready', nodes: 3, edges: 2 };

let sent: FromExplorer[];
/** One entry for each file opened, with the function that finishes it. */
let opened: { bytes: ArrayBuffer; layout: NonNullable<OpenOptions['layout']>; finish(result: OpenResult): void; crash(error: Error): void }[];
/** One entry for each fetch, with the functions that end the wait. */
let fetches: { url: string; arrive(bytes: ArrayBuffer): void; fail(error: Error): void }[];
/** One entry for each layout run, with the functions that end it. */
let runs: { request: LayoutRequest; signal: AbortSignal; sentBefore: FromExplorer[]; finish(bytes: Uint8Array): void; fail(error: Error): void }[];
let onError: (error: Error) => void;
let explorers: ExplorerOptions[];
let bar: HTMLElement;
let reload: HTMLButtonElement;
let clock: number;
let receive: (message: ToExplorer) => void;

beforeEach(() => {
  [sent, opened, explorers, fetches, runs, clock] = [[], [], [], [], [], 1000];
  document.documentElement.removeAttribute('style');
  document.body.innerHTML = '<div id="changed" hidden><span id="notice"></span><button id="reload"></button></div><div id="stage"></div>';
  bar = document.getElementById('changed')!;
  reload = document.getElementById('reload') as HTMLButtonElement;
  receive = startPage({
    stage: document.getElementById('stage')!,
    bar,
    notice: document.getElementById('notice')!,
    reload,
    root: document.documentElement,
    post: (message) => sent.push(message),
    createWorker: () => { throw new Error('No worker in this test'); },
    createExplorer: (_container, options: ExplorerOptions) => {
      explorers.push(options);
      onError = (error) => options.onError!(error);
      return {
        open: (bytes, options) => new Promise((finish, crash) => opened.push({ bytes, layout: options!.layout!, finish, crash })),
        cancel: () => {},
        dispose: () => {},
      };
    },
    fetchBytes: (url) => new Promise((arrive, fail) => fetches.push({ url, arrive, fail })),
    layouts: {
      run: (request, signal) => new Promise((finish, fail) => {
        runs.push({ request, signal, sentBefore: [...sent], finish, fail });
        signal.addEventListener('abort', () => fail(signal.reason as Error));
      }),
    },
    now: () => clock,
  });
});

const settle = () => new Promise((resolve) => setTimeout(resolve));
const open = (version: number, more: Partial<Extract<ToExplorer, { type: 'open' }>> = {}) =>
  receive({ type: 'open', version, engine: 'dot', ...more });

/** Opens a file whose bytes have arrived: the viewer is parsing it. */
async function openAndFetch(version: number, more: Partial<Extract<ToExplorer, { type: 'open' }>> = {}, bytes = new ArrayBuffer(4)) {
  open(version, more);
  fetches.at(-1)!.arrive(bytes);
  await settle();
  return opened.at(-1)!;
}

describe('startPage', () => {
  it('posts nothing by itself: the script says it is ready once it listens', () => {
    expect(sent).toEqual([]);
  });

  it('fetches the file, says how much arrived, shows it and reports the counts', async () => {
    const bytes = new ArrayBuffer(4);
    open(7);
    expect(fetches.map(({ url }) => url)).toEqual(['/file?v=7']);
    expect(sent).toEqual([]);

    fetches[0]!.arrive(bytes);
    await settle();
    expect(opened[0]!.bytes).toBe(bytes);
    expect(sent).toEqual([{ type: 'received', byteLength: 4 }]);

    opened[0]!.finish(READY);
    await settle();
    expect(sent.slice(1)).toEqual([{ type: 'result', result: READY }]);
  });

  it('drops a file whose bytes arrive after a newer one was asked for', async () => {
    open(1);
    open(2);
    fetches[0]!.arrive(new ArrayBuffer(10));
    await settle();
    expect(opened).toEqual([]);
    expect(sent).toEqual([]);

    fetches[1]!.arrive(new ArrayBuffer(20));
    await settle();
    expect(opened).toHaveLength(1);
    expect(sent).toEqual([{ type: 'received', byteLength: 20 }]);
  });

  it('reports a file that cannot be fetched, but not one that was replaced meanwhile', async () => {
    open(1);
    fetches[0]!.fail(new Error('/file?v=1 answered 404'));
    await settle();
    expect(sent).toEqual([{ type: 'failed', message: '/file?v=1 answered 404' }]);

    open(2);
    open(3);
    fetches[1]!.fail(new Error('/file?v=2 answered 404'));
    await settle();
    expect(sent).toHaveLength(1);
  });

  it('starts the controls where Kotlin says, and reports where they go', async () => {
    await openAndFetch(1, { controlsCorner: 'top-right' });
    await openAndFetch(2, { controlsCorner: 'top-left' });
    expect(explorers.map(({ controlsCorner }) => controlsCorner)).toEqual(['top-right']);
    explorers[0]!.onControlsMoved!('bottom-left');
    expect(sent.at(-1)).toEqual({ type: 'controls-moved', corner: 'bottom-left' });
  });

  it('leaves the message out of an error, because it may quote the file', async () => {
    const file = await openAndFetch(1);
    file.finish({ status: 'error', message: 'syntax error near secret', line: 4, column: 7 });
    await settle();
    expect(sent.slice(1)).toEqual([{ type: 'result', result: { status: 'error', line: 4, column: 7 } }]);
  });

  it('shows the bar for a change, and fetches nothing', () => {
    receive({ type: 'changed' });
    expect(bar.hidden).toBe(false);
    expect(bar.textContent).toBe('File changed');
    expect(fetches).toEqual([]);
    expect(sent).toEqual([]);
  });

  it('asks for the file on Reload, and hides the bar once it is told to open', () => {
    receive({ type: 'changed' });
    reload.click();
    expect(sent).toEqual([{ type: 'reload' }]);
    open(2);
    expect(bar.hidden).toBe(true);
  });

  it('keeps the bar for a change made while parsing', async () => {
    const file = await openAndFetch(1);
    receive({ type: 'changed' });
    file.finish(READY);
    await settle();
    expect(bar.hidden).toBe(false);
  });

  it("takes the IDE's colours as variables on the root", () => {
    const colors: ThemeColors = {
      foreground: '#bbbbbb', background: '#2b2b2b', error: '#ff5555', errorBackground: 'rgba(255,85,85,.1)', errorBorder: '#aa3333', fontFamily: 'monospace',
    };
    receive({ type: 'theme', colors });

    const { style } = document.documentElement;
    expect(style.getPropertyValue('--dot-foreground')).toBe('#bbbbbb');
    expect(style.getPropertyValue('--dot-background')).toBe('#2b2b2b');
    expect(fetches).toEqual([]);
  });

  it('reports failures after opening', async () => {
    await openAndFetch(1);
    onError(new Error('WebGL context lost'));
    expect(sent.at(-1)).toEqual({ type: 'failed', message: 'WebGL context lost' });
  });

  it('reports an open that throws', async () => {
    const file = await openAndFetch(1);
    file.crash(new Error('Out of memory'));
    await settle();
    expect(sent.slice(1)).toEqual([{ type: 'failed', message: 'Out of memory' }]);
  });
});

describe('a layout', () => {
  /** A file without positions is open, and the viewer has asked for its layout. */
  async function start(more: Partial<Extract<ToExplorer, { type: 'open' }>> = {}) {
    const file = await openAndFetch(5, { engine: 'neato', ...more });
    const controller = new AbortController();
    const result = file.layout(controller.signal);
    result.catch(() => {});
    return { file, controller, result };
  }
  /** The same, with the file fetched again and the worker running. */
  async function running(source = new TextEncoder().encode('graph { a -- b }')) {
    const started = await start();
    fetches.at(-1)!.arrive(source.buffer as ArrayBuffer);
    await settle();
    return { ...started, run: runs.at(-1)! };
  }

  it('fetches the file again, so the page keeps no second copy of it', async () => {
    await start();
    expect(fetches.map(({ url }) => url)).toEqual(['/file?v=5', '/file?v=5']);
    expect(runs).toEqual([]);
  });

  it('says it started, with the engine, before the worker starts', async () => {
    const { run } = await running();

    expect(run.sentBefore.at(-1)).toEqual({ type: 'layout', state: 'started', engine: 'neato' });
    expect(run.request.engine).toBe('neato');
    expect(new TextDecoder().decode(run.request.source)).toBe('graph { a -- b }');
  });

  it('gives the viewer the laid-out graph, and says how long it took', async () => {
    const { run, result } = await running();
    clock += 2345.6;
    const laidOut = new TextEncoder().encode('laid out');
    run.finish(laidOut);

    expect(await result).toBe(laidOut.buffer);
    expect(sent.at(-1)).toEqual({ type: 'layout', state: 'done', engine: 'neato', ms: 2346 });
  });

  it('gives the viewer only the graph when the bytes are part of a larger buffer', async () => {
    const { run, result } = await running();
    run.finish(new TextEncoder().encode('xxlaid outxx').subarray(2, 10));

    expect(new TextDecoder().decode(await result)).toBe('laid out');
  });

  it('shows why it ended, and tells Kotlin the kind of problem and never the words', async () => {
    const { run, result } = await running();
    const message = 'The neato layout was stopped after 2 hours. Another engine may manage it: use Select Layout Engine.';
    run.fail(new LayoutError('out of time', message));

    await expect(result).rejects.toThrow(message);
    expect(sent.at(-1)).toEqual({ type: 'layout', state: 'failed', engine: 'neato', problem: 'out of time' });
  });

  it('counts a failure of any other kind as failed', async () => {
    const { run, result } = await running();
    run.fail(new Error('something else'));

    await expect(result).rejects.toThrow('something else');
    expect(sent.at(-1)).toEqual({ type: 'layout', state: 'failed', engine: 'neato', problem: 'failed' });
  });

  it('is ended by Cancel, and says so', async () => {
    const { run, controller, result, file } = await running();
    controller.abort();

    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(run.signal.aborted).toBe(true);
    expect(sent.at(-1)).toEqual({ type: 'layout', state: 'cancelled', engine: 'neato' });

    file.finish({ status: 'cancelled' });
    await settle();
    expect(bar.hidden).toBe(false);
    expect(bar.textContent).toBe('Layout cancelled');
    expect(sent.at(-1)).toEqual({ type: 'result', result: { status: 'cancelled' } });
  });

  it('starts no worker when it is cancelled while the file is fetched again', async () => {
    const { controller, result } = await start();
    controller.abort();
    fetches.at(-1)!.arrive(new ArrayBuffer(1));

    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(runs).toEqual([]);
    expect(sent.filter(({ type }) => type === 'layout')).toEqual([]);
  });

  it('fails when the file is no longer there to fetch again', async () => {
    const { result } = await start();
    fetches.at(-1)!.fail(new Error('/file?v=5 answered 404'));

    await expect(result).rejects.toThrow('/file?v=5 answered 404');
    expect(runs).toEqual([]);
    expect(sent.filter(({ type }) => type === 'layout')).toEqual([]);
  });

  it('shows the problem Kotlin sent with the file, and starts no worker', async () => {
    const problem = 'The neato layout ran out of memory. Another engine may manage it: use Select Layout Engine.';
    const { result } = await start({ layoutProblem: problem });

    await expect(result).rejects.toThrow(problem);
    await settle();
    expect(fetches).toHaveLength(1);
    expect(runs).toEqual([]);
    expect(sent.filter(({ type }) => type === 'layout')).toEqual([]);
  });

  it('uses the engine that came with the file it is for', async () => {
    const first = await openAndFetch(1, { engine: 'fdp' });
    const second = await openAndFetch(2, { engine: 'circo' });
    void second.layout(new AbortController().signal);
    fetches.at(-1)!.arrive(new ArrayBuffer(1));
    await settle();

    expect(fetches.at(-1)!.url).toBe('/file?v=2');
    expect(runs[0]!.request.engine).toBe('circo');
    expect(first).not.toBe(second);
  });

  it('can be started again with Reload after Cancel, but not when another file replaced it', async () => {
    await start();
    await openAndFetch(6);
    opened[0]!.finish({ status: 'cancelled' });
    await settle();
    expect(bar.hidden).toBe(true);
    opened[1]!.finish({ status: 'cancelled' });
    await settle();
    expect(bar.hidden).toBe(false);
    expect(bar.textContent).toBe('Layout cancelled');
  });
});

describe('the focus', () => {
  const graph = () => document.getElementById('graph')!;
  const setFocus = (hasFocus: boolean) => vi.spyOn(document, 'hasFocus').mockReturnValue(hasFocus);
  beforeEach(() => {
    document.getElementById('stage')!.innerHTML = '<div id="graph" role="application" tabindex="0"></div>';
  });
  afterEach(() => void vi.restoreAllMocks());

  const openFile = async () => {
    const file = await openAndFetch(1);
    file.finish(READY);
    await settle();
  };

  it('goes to the graph once it is open', async () => {
    setFocus(true);
    await openFile();
    expect(document.activeElement).toBe(graph());
  });

  it('is never taken from another part of the IDE, but follows when the tab gets it', async () => {
    setFocus(false);
    await openFile();
    expect(document.activeElement).toBe(document.body);
    setFocus(true);
    dispatchEvent(new Event('focus'));
    expect(document.activeElement).toBe(graph());
  });

  it('stays where the user put it in the graph', async () => {
    setFocus(true);
    const search = document.createElement('input');
    document.getElementById('stage')!.append(search);
    search.focus();
    await openFile();
    dispatchEvent(new Event('focus'));
    expect(document.activeElement).toBe(search);
  });

  it('goes from Reload to the graph, because Reload is hidden', async () => {
    setFocus(true);
    bar.hidden = false;
    reload.focus();
    open(1);
    // As browsers do, jsdom takes the focus from a hidden element at the next frame.
    await vi.waitUntil(() => document.activeElement === document.body);
    fetches[0]!.arrive(new ArrayBuffer(1));
    await settle();
    opened[0]!.finish(READY);
    await settle();
    expect(document.activeElement).toBe(graph());
  });
});
