// @vitest-environment jsdom
import type { ExplorerOptions, OpenOptions, OpenResult } from '@knowvah/dot-explorer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromWebview } from '../explorer-protocol.js';
import { startPage } from './page.js';

const READY: OpenResult = { status: 'ready', nodes: 3, edges: 2 };

let sent: FromWebview[];
/** One entry for each file opened, with the function that finishes it. */
let opened: { bytes: ArrayBuffer; layout: NonNullable<OpenOptions['layout']>; finish(result: OpenResult): void; crash(error: Error): void }[];
let onError: (error: Error) => void;
let explorers: ExplorerOptions[];
let bar: HTMLElement;
let reload: HTMLButtonElement;
let receive: ReturnType<typeof startPage>;

beforeEach(() => {
  [sent, opened, explorers] = [[], [], []];
  document.body.innerHTML = '<div id="changed" hidden><span id="notice"></span><button id="reload"></button></div><div id="stage"></div>';
  bar = document.getElementById('changed')!;
  reload = document.getElementById('reload') as HTMLButtonElement;
  receive = startPage({
    stage: document.getElementById('stage')!,
    bar,
    notice: document.getElementById('notice')!,
    reload,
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
  });
});

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('startPage', () => {
  it('says it is ready', () => {
    expect(sent).toEqual([{ type: 'ready' }]);
  });

  it('opens the bytes and reports the result', async () => {
    const bytes = new ArrayBuffer(4);
    receive({ type: 'open', bytes });
    expect(opened[0].bytes).toBe(bytes);
    opened[0].finish(READY);
    await settle();
    expect(sent.slice(1)).toEqual([{ type: 'received', byteLength: 4 }, { type: 'result', result: READY }]);
  });

  it('starts the controls where the host says, and reports where they go', () => {
    receive({ type: 'open', bytes: new ArrayBuffer(1), controlsCorner: 'top-right' });
    receive({ type: 'open', bytes: new ArrayBuffer(1), controlsCorner: 'top-left' });
    expect(explorers.map(({ controlsCorner }) => controlsCorner)).toEqual(['top-right']);
    explorers[0].onControlsMoved!('bottom-left');
    expect(sent.at(-1)).toEqual({ type: 'controls-moved', corner: 'bottom-left' });
  });

  it('leaves the message out of an error, because it may quote the file', async () => {
    receive({ type: 'open', bytes: new ArrayBuffer(1) });
    opened[0].finish({ status: 'error', message: 'syntax error near secret', line: 4, column: 7 });
    await settle();
    expect(sent.slice(2)).toEqual([{ type: 'result', result: { status: 'error', line: 4, column: 7 } }]);
  });

  it('shows the bar for a change, and parses nothing', () => {
    receive({ type: 'changed' });
    expect(bar.hidden).toBe(false);
    expect(bar.textContent).toBe('File changed');
    expect(opened).toEqual([]);
    expect(sent).toEqual([{ type: 'ready' }]);
  });

  it('asks for the file on Reload, and hides the bar once it comes', () => {
    receive({ type: 'changed' });
    reload.click();
    expect(sent.slice(1)).toEqual([{ type: 'reload' }]);
    receive({ type: 'open', bytes: new ArrayBuffer(1) });
    expect(bar.hidden).toBe(true);
  });

  it('keeps the bar for a change made while parsing', async () => {
    receive({ type: 'open', bytes: new ArrayBuffer(1) });
    receive({ type: 'changed' });
    opened[0].finish(READY);
    await settle();
    expect(bar.hidden).toBe(false);
  });

  describe('a layout', () => {
    const start = () => {
      receive({ type: 'open', bytes: new ArrayBuffer(1) });
      const controller = new AbortController();
      const result = opened[0].layout(controller.signal);
      return { controller, result };
    };

    it('is asked of the host, which answers with the bytes', async () => {
      const { controller, result } = start();
      expect(sent.slice(2)).toEqual([{ type: 'lay-out', layout: 1 }]);
      const bytes = new ArrayBuffer(2);
      receive({ type: 'laid-out', layout: 1, bytes });
      expect(await result).toBe(bytes);
      controller.abort();
      expect(sent).toHaveLength(3);
    });

    it('passes on why it failed', async () => {
      const { result } = start();
      receive({ type: 'layout-failed', layout: 1, message: 'Out of memory' });
      await expect(result).rejects.toThrow('Out of memory');
    });

    it('is cancelled at the host, whose late answer is ignored', () => {
      const { controller } = start();
      controller.abort();
      expect(sent.slice(3)).toEqual([{ type: 'cancel-layout', layout: 1 }]);
      receive({ type: 'laid-out', layout: 1, bytes: new ArrayBuffer(2) });
      receive({ type: 'layout-failed', layout: 1, message: 'late' });
      expect(sent).toHaveLength(4);
    });

    it('can be started again with Reload after Cancel, but not when another file replaced it', async () => {
      start();
      receive({ type: 'open', bytes: new ArrayBuffer(1) });
      opened[0].finish({ status: 'cancelled' });
      await settle();
      expect(bar.hidden).toBe(true);
      opened[1].finish({ status: 'cancelled' });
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
      receive({ type: 'open', bytes: new ArrayBuffer(1) });
      opened[0].finish(READY);
      await settle();
    };

    it('goes to the graph once it is open', async () => {
      setFocus(true);
      await openFile();
      expect(document.activeElement).toBe(graph());
    });

    it('is never taken from another part of VS Code, but follows when the panel gets it', async () => {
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
      receive({ type: 'open', bytes: new ArrayBuffer(1) });
      // As browsers do, jsdom takes the focus from a hidden element at the next frame.
      await vi.waitUntil(() => document.activeElement === document.body);
      opened[0].finish(READY);
      await settle();
      expect(document.activeElement).toBe(graph());
    });
  });

  it('reports failures after opening', () => {
    onError(new Error('WebGL context lost'));
    expect(sent.slice(1)).toEqual([{ type: 'failed', message: 'WebGL context lost' }]);
  });

  it('reports an open that throws', async () => {
    receive({ type: 'open', bytes: new ArrayBuffer(1) });
    opened[0].crash(new Error('Out of memory'));
    await settle();
    expect(sent.slice(2)).toEqual([{ type: 'failed', message: 'Out of memory' }]);
  });
});
