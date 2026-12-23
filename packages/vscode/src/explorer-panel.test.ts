import type { ControlsCorner } from '@knowvah/dot-explorer';
import type * as vscode from 'vscode';
import { beforeEach, describe, expect, it } from 'vitest';
import { createExplorerPanels, type ExplorerPanels } from './explorer-panel.js';
import type { FromWebview, ToWebview } from './explorer-protocol.js';
import { LayoutError } from './layout-service.js';

const uri = (path: string) => ({ path, toString: () => `file://${path}` }) as vscode.Uri;
const FILE = uri('/graphs/big.gv');
const decode = (bytes: ArrayBuffer) => new TextDecoder().decode(bytes);

/** Stands in for VS Code's panel. Like the real one, it throws if its webview is used after closing. */
class FakePanel {
  sent: ToWebview[] = [];
  reveals = 0;
  disposed = false;
  receive: (message: FromWebview) => void = () => {};
  private onDispose = () => {};
  active = false;
  constructor(public title: string) {}

  get webview() {
    if (this.disposed) throw new Error('Webview is disposed');
    return {
      postMessage: async (message: ToWebview) => this.sent.push(message) > 0,
      onDidReceiveMessage: (listener: (message: FromWebview) => void) => (this.receive = listener),
    };
  }
  onDidDispose(listener: () => void) { this.onDispose = listener; }
  reveal() { this.reveals++; }
  dispose() {
    this.disposed = true;
    this.onDispose();
  }
}

let created: FakePanel[];
let logged: string[];
let seen: FromWebview[];
let read: (file: vscode.Uri) => Promise<string>;
let panels: ExplorerPanels;
let engine: string;
let corner: ControlsCorner | undefined;
/** One entry for each layout started, with the functions that finish it. */
let layouts: { text: string; engine: string; signal: AbortSignal; finish(text: string): void; fail(error: Error): void }[];

beforeEach(() => {
  [created, logged, seen, layouts] = [[], [], [], []];
  engine = 'neato';
  corner = undefined;
  read = async () => 'graph { a }';
  panels = createExplorerPanels({
    createPanel: (title) => {
      created.push(new FakePanel(title));
      return created.at(-1) as unknown as vscode.WebviewPanel;
    },
    read: (file) => read(file),
    engineOf: async () => engine,
    layouts: {
      run: ({ source, engine: used }, signal) => new Promise((resolve, fail) => {
        const finish = (text: string) => resolve(new TextEncoder().encode(text));
        layouts.push({ text: new TextDecoder().decode(source), engine: used, signal, finish, fail });
      }),
    },
    controls: { corner: () => corner, keep: (next) => (corner = next) },
    log: { info: (line) => logged.push(`info ${line}`), error: (line) => logged.push(`error ${line}`) },
    observe: (message) => seen.push(message),
  });
});

const settle = () => new Promise((resolve) => setTimeout(resolve));
const edit = (file = FILE, changes: unknown[] = [{}]) =>
  panels.changed({ document: { uri: file }, contentChanges: changes } as unknown as vscode.TextDocumentChangeEvent);

async function openReady(): Promise<FakePanel> {
  panels.open(FILE);
  created[0].receive({ type: 'ready' });
  await settle();
  return created[0];
}

describe('createExplorerPanels', () => {
  it('sends the text once the page is ready, not before', async () => {
    panels.open(FILE);
    await settle();
    expect(created[0].title).toBe('Explore big.gv');
    expect(created[0].sent).toEqual([]);
    created[0].receive({ type: 'ready' });
    await settle();
    const [message] = created[0].sent as Extract<ToWebview, { type: 'open' }>[];
    expect(message.type).toBe('open');
    expect(message.bytes).toBeInstanceOf(ArrayBuffer);
    expect(decode(message.bytes)).toBe('graph { a }');
  });

  it('reveals the open panel instead of adding one', () => {
    panels.open(FILE);
    panels.open(FILE);
    panels.open(uri('/graphs/other.gv'));
    expect(created.map(({ title, reveals }) => [title, reveals])).toEqual([['Explore big.gv', 1], ['Explore other.gv', 0]]);
  });

  it('keeps where the user put the controls, for every file', async () => {
    const panel = await openReady();
    expect(panel.sent[0]).toMatchObject({ controlsCorner: undefined });
    panel.receive({ type: 'controls-moved', corner: 'top-left' });
    panels.open(uri('/graphs/other.gv'));
    created[1].receive({ type: 'ready' });
    await settle();
    expect(created[1].sent[0]).toMatchObject({ type: 'open', controlsCorner: 'top-left' });
  });

  it('marks an edit as changed and sends no bytes', async () => {
    const panel = await openReady();
    edit();
    await settle();
    expect(panel.sent.slice(1)).toEqual([{ type: 'changed' }]);
  });

  it('ignores edits to other files, and events without an edit', async () => {
    const panel = await openReady();
    edit(uri('/graphs/other.gv'));
    edit(FILE, []);
    expect(panel.sent).toHaveLength(1);
  });

  it('sends the current text on reload', async () => {
    const panel = await openReady();
    read = async () => 'graph { b }';
    panel.receive({ type: 'reload' });
    await settle();
    expect(decode((panel.sent[1] as { bytes: ArrayBuffer }).bytes)).toBe('graph { b }');
  });

  it('ignores everything after the panel closes, even while reading', async () => {
    panels.open(FILE);
    const [panel] = created;
    panel.receive({ type: 'ready' });
    panel.dispose();
    panel.receive({ type: 'result', result: { status: 'cancelled' } });
    edit();
    await settle();
    expect(panel.sent).toEqual([]);
    expect(logged).toEqual([]);
    panels.open(FILE);
    expect(created).toHaveLength(2);
  });

  describe('a file without positions', () => {
    async function startLayout() {
      const panel = await openReady();
      panel.receive({ type: 'lay-out', layout: 1 });
      await settle();
      return panel;
    }

    it('is laid out with its engine, which the title shows', async () => {
      const panel = await startLayout();
      expect(layouts).toMatchObject([{ text: 'graph { a }', engine: 'neato' }]);
      expect(panel.title).toBe('Explore big.gv (neato)');
      layouts[0].finish('graph { a [pos="1,1"] }');
      await settle();
      const [, message] = panel.sent as Extract<ToWebview, { type: 'laid-out' }>[];
      expect(message).toMatchObject({ type: 'laid-out', layout: 1 });
      expect(decode(message.bytes)).toBe('graph { a [pos="1,1"] }');
      expect(logged).toEqual([expect.stringMatching(/^info big\.gv: laid out with neato in \d+\.\d s$/)]);
    });

    it('tells the page why a layout failed, and logs only the kind of problem', async () => {
      const panel = await startLayout();
      layouts[0].fail(new LayoutError('failed', 'bad attribute: secret'));
      await settle();
      expect(panel.sent[1]).toEqual({ type: 'layout-failed', layout: 1, message: 'bad attribute: secret' });
      panel.receive({ type: 'lay-out', layout: 2 });
      await settle();
      layouts[1].fail(new Error('secret'));
      await settle();
      expect(logged).toEqual(['error big.gv: the neato layout ended: failed', 'error big.gv: the neato layout failed']);
    });

    it('stops only the layout that the page cancels, and then says nothing', async () => {
      const panel = await startLayout();
      panel.receive({ type: 'cancel-layout', layout: 7 });
      expect(layouts[0].signal.aborted).toBe(false);
      panel.receive({ type: 'cancel-layout', layout: 1 });
      expect(layouts[0].signal.aborted).toBe(true);
      layouts[0].fail(new Error('aborted'));
      await settle();
      expect(panel.sent).toHaveLength(1);
      expect(logged).toEqual([]);
    });

    it('can be cancelled before its layout starts', async () => {
      const panel = await openReady();
      panel.receive({ type: 'lay-out', layout: 1 });
      panel.receive({ type: 'cancel-layout', layout: 1 });
      await settle();
      expect(layouts).toEqual([]);
    });

    it('ends the layout on Reload, and when the panel closes', async () => {
      const panel = await startLayout();
      panel.receive({ type: 'reload' });
      await settle();
      expect(layouts[0].signal.aborted).toBe(true);
      layouts[0].finish('late');
      await settle();
      expect(panel.sent.map(({ type }) => type)).toEqual(['open', 'open']);
      expect(panel.title).toBe('Explore big.gv');
      panel.receive({ type: 'lay-out', layout: 2 });
      await settle();
      panel.dispose();
      expect(layouts[1].signal.aborted).toBe(true);
    });

    it('is sent again when its engine changes', async () => {
      const panel = await startLayout();
      engine = 'circo';
      expect(panels.engineChanged(FILE)).toBe(true);
      await settle();
      expect(panel.sent.at(-1)!.type).toBe('open');
      panel.receive({ type: 'lay-out', layout: 2 });
      await settle();
      expect(layouts[1].engine).toBe('circo');
      expect(panel.title).toBe('Explore big.gv (circo)');
    });
  });

  it('keeps a file that has positions when its engine changes', async () => {
    const panel = await openReady();
    expect(panels.engineChanged(FILE)).toBe(false);
    expect(panels.engineChanged(uri('/graphs/other.gv'))).toBe(false);
    await settle();
    expect(panel.sent).toHaveLength(1);
  });

  it('knows the file in the active panel', () => {
    panels.open(FILE);
    expect(panels.active()).toBeUndefined();
    created[0].active = true;
    expect(panels.active()).toBe(FILE);
  });

  it('logs what the page reports, and passes it on', async () => {
    const panel = await openReady();
    const messages: FromWebview[] = [
      { type: 'result', result: { status: 'ready', nodes: 3, edges: 2 } },
      { type: 'result', result: { status: 'needs-layout', nodes: 3, positioned: 1 } },
      { type: 'result', result: { status: 'cancelled' } },
      { type: 'result', result: { status: 'error', line: 4, column: 7 } },
      { type: 'result', result: { status: 'error' } },
      { type: 'failed', message: 'WebGL context lost' },
      { type: 'violation', directive: 'img-src', blocked: 'data' },
    ];
    messages.forEach((message) => panel.receive(message));
    expect(logged).toEqual([
      'info big.gv: ready, 3 nodes, 2 edges',
      'info big.gv: needs a layout, 1 of 3 nodes have positions',
      'info big.gv: cancelled',
      'error big.gv: error, line 4, column 7',
      'error big.gv: error, see the panel',
      'error big.gv: WebGL context lost',
      'error big.gv: the content policy blocked data (img-src)',
    ]);
    expect(seen.slice(1)).toEqual(messages);
  });

  it('logs how long sending the file took', async () => {
    const panel = await openReady();
    panel.receive({ type: 'received', byteLength: 2_500_000 });
    expect(logged).toEqual([expect.stringMatching(/^info big\.gv: sent 2\.5 MB in \d+ ms$/)]);
  });

  it('logs a file that cannot be read', async () => {
    read = async () => { throw new Error('No such file'); };
    const panel = await openReady();
    expect(panel.sent).toEqual([]);
    expect(logged).toEqual(['error big.gv: could not be read: No such file']);
  });

  it('closes every panel when disposed', () => {
    panels.open(FILE);
    panels.open(uri('/graphs/other.gv'));
    panels.dispose();
    expect(created.map(({ disposed }) => disposed)).toEqual([true, true]);
  });
});
