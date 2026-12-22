// @vitest-environment jsdom
import type { ExplorerOptions, OpenResult } from '@knowvah/dot-explorer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromWebview } from '../explorer-protocol.js';
import { startPage } from './page.js';

const READY: OpenResult = { status: 'ready', nodes: 3, edges: 2 };

let sent: FromWebview[];
/** One entry for each file opened, with the function that finishes it. */
let opened: { bytes: ArrayBuffer; finish(result: OpenResult): void; crash(error: Error): void }[];
let onError: (error: Error) => void;
let bar: HTMLElement;
let reload: HTMLButtonElement;
let receive: ReturnType<typeof startPage>;

beforeEach(() => {
  [sent, opened] = [[], []];
  document.body.innerHTML = '<div id="changed" hidden><button id="reload"></button></div><div id="stage"></div>';
  bar = document.getElementById('changed')!;
  reload = document.getElementById('reload') as HTMLButtonElement;
  receive = startPage({
    stage: document.getElementById('stage')!,
    bar,
    reload,
    post: (message) => sent.push(message),
    createWorker: () => { throw new Error('No worker in this test'); },
    createExplorer: (_container, options: ExplorerOptions) => {
      onError = (error) => options.onError!(error);
      return {
        open: (bytes) => new Promise((finish, crash) => opened.push({ bytes, finish, crash })),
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

  it('leaves the message out of an error, because it may quote the file', async () => {
    receive({ type: 'open', bytes: new ArrayBuffer(1) });
    opened[0].finish({ status: 'error', message: 'syntax error near secret', line: 4, column: 7 });
    await settle();
    expect(sent.slice(2)).toEqual([{ type: 'result', result: { status: 'error', line: 4, column: 7 } }]);
  });

  it('shows the bar for a change, and parses nothing', () => {
    receive({ type: 'changed' });
    expect(bar.hidden).toBe(false);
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
