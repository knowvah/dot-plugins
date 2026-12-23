import MarkdownIt from 'markdown-it';
import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeDocument, fakeContext, resetEditor, Uri } from '../test/helpers/fake-vscode.js';
import { activate } from './extension.js';
import { LARGE_FILE_BYTES } from './explorer-offer.js';
import { createLayoutService } from './layout-service.js';
import type { PreviewResult } from './preview.js';
import { DotRenderService, type RenderRequest } from './render-service.js';

vi.mock('vscode', async () => (await import('../test/helpers/fake-vscode.js')).vscode);

vi.mock('./layout-service.js', { spy: true });

const GRAPH = 'graph { a }';
const NEATO_GRAPH = `// engine: neato\n${GRAPH}`;
const EXPLORE = 'dot.openInExplorer';
/** Longer than the pause after typing. */
const PAUSE_MS = 250;

let editor: ReturnType<typeof resetEditor>;
let context: ReturnType<typeof fakeContext>;
let requests: RenderRequest[];
/** Stands in for the render worker, which has tests of its own. */
let render: (request: RenderRequest) => Promise<PreviewResult>;

const start = (mode?: Parameters<typeof fakeContext>[0]) => {
  context = fakeContext(mode);
  return activate(context as unknown as vscode.ExtensionContext);
};
const settle = () => vi.advanceTimersByTimeAsync(0);
const pause = () => vi.advanceTimersByTimeAsync(PAUSE_MS);

beforeEach(() => {
  vi.useFakeTimers();
  editor = resetEditor();
  requests = [];
  render = async ({ dot }) => ({ svg: `<svg>${dot}</svg>` });
  vi.spyOn(DotRenderService.prototype, 'render').mockImplementation((request) => {
    requests.push(request);
    return render(request);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function preview(text = GRAPH, path = '/graphs/a.gv'): Promise<FakeDocument> {
  const document = editor.open(path, text);
  editor.run('dot.showPreview');
  await settle();
  return document;
}
async function selectEngine(engine: string | undefined): Promise<void> {
  editor.pick = () => engine;
  editor.run('dot.selectEngine');
  await settle();
}
const warnings = (document: FakeDocument) => editor.diagnostics.get(document.uri.toString()) ?? [];

describe('the preview', () => {
  beforeEach(() => void start());

  it('shows the graph beside the editor, without scripts', async () => {
    await preview();
    expect(editor.panels).toHaveLength(1);
    const [panel] = editor.panels;
    expect([panel.viewType, panel.title, panel.options.enableScripts]).toEqual(['dot.preview', 'Preview a.gv', false]);
    expect(panel.html).toContain(`<svg>${GRAPH}</svg>`);
    expect(requests).toEqual([{ dot: GRAPH, engine: 'dot', useCurrentColor: false }]);
  });

  it('keeps one panel per file', async () => {
    const first = await preview();
    await preview(GRAPH, '/graphs/b.gv');
    editor.focus(first);
    editor.run('dot.showPreview');
    expect(editor.panels.map(({ title, reveals }) => [title, reveals])).toEqual([['Preview a.gv', 2], ['Preview b.gv', 1]]);
  });

  it('opens a new panel after the old one was closed', async () => {
    await preview();
    editor.panels[0].dispose();
    editor.run('dot.showPreview');
    expect(editor.panels).toHaveLength(2);
  });

  it('ignores other languages, and having no editor', () => {
    editor.run('dot.showPreview');
    editor.open('/notes.md', '# hi', 'markdown');
    editor.run('dot.showPreview');
    expect(editor.panels).toEqual([]);
  });

  it('follows edits once typing pauses', async () => {
    const document = await preview();
    editor.type(document, 'graph { b');
    editor.type(document, 'graph { b }');
    expect(requests).toHaveLength(1);
    await pause();
    expect(requests.slice(1).map(({ dot }) => dot)).toEqual(['graph { b }']);
    expect(editor.panels[0].html).toContain('graph { b }');
  });

  it('ignores edits to a file without a preview', async () => {
    editor.type(editor.open('/graphs/a.gv', GRAPH), 'graph { b }');
    await pause();
    expect(requests).toEqual([]);
  });

  it('drops a slow render once the text has changed or the panel has closed', async () => {
    const document = await preview();
    const slow: ((result: PreviewResult) => void)[] = [];
    render = () => new Promise((resolve) => slow.push(resolve));
    editor.run('dot.showPreview');
    document.setText('graph { newer }');
    slow[0]({ svg: '<svg>stale</svg>' });
    await settle();
    expect(editor.panels[0].html).not.toContain('stale');

    editor.run('dot.showPreview');
    editor.panels[0].dispose();
    slow[1]({ svg: '<svg>late</svg>', timedOut: true });
    await settle();
    expect(editor.panels[0].html).not.toContain('late');
    expect(editor.notices).toEqual([]);
  });

  it.each([
    ['its panel is closed', () => editor.panels[0].dispose()],
    ['the extension stops', () => context.subscriptions.forEach((item) => item.dispose())],
  ])('does not render after an edit if %s first', async (_, stop) => {
    const document = await preview();
    editor.type(document, 'graph { b }');
    stop();
    await pause();
    expect(requests).toHaveLength(1);
  });

  it('shows an error', async () => {
    render = async () => ({ error: 'bad <graph>' });
    await preview();
    expect(editor.panels[0].html).toContain('bad &lt;graph&gt;');
  });

  it.each([
    [{}, 60_000],
    [{ 'dot.preview.renderTimeoutSeconds': 5 }, 5_000],
    [{ 'dot.preview.renderTimeoutSeconds': 0 }, 1_000],
  ])('reads the time limit from the settings: %o', async (settings, expected) => {
    editor.settings = settings;
    await preview();
    const service = vi.mocked(DotRenderService.prototype.render).mock.contexts[0] as DotRenderService;
    expect(service['timeoutMs']()).toBe(expected);
  });
});

describe('the layout engine', () => {
  beforeEach(() => void start());
  const engineUsed = () => requests.at(-1)?.engine;

  it.each([
    ['neato', 'neato'],
    ['NEATO', 'neato'],
    ['nonsense', 'dot'],
  ])('comes from the settings: %s', async (setting, expected) => {
    editor.settings = { 'dot.preview.defaultEngine': setting };
    await preview();
    expect(engineUsed()).toBe(expected);
  });

  it('comes from the file before the settings, and shows in the title', async () => {
    editor.settings = { 'dot.preview.defaultEngine': 'fdp' };
    await preview(NEATO_GRAPH);
    expect(engineUsed()).toBe('neato');
    expect(editor.panels[0].title).toBe('Preview a.gv (neato)');
  });

  it('can be picked for a file, and is remembered until the usual one is picked', async () => {
    const document = await preview();
    await selectEngine('circo');
    expect(engineUsed()).toBe('circo');
    expect([...editor.state]).toEqual([[`dot.engine:${document.uri}`, 'circo']]);
    await selectEngine('dot');
    expect(engineUsed()).toBe('dot');
    expect(editor.state.size).toBe(0);
  });

  it('stays the same if nothing is picked, or there is no graph to pick for', async () => {
    await preview();
    await selectEngine(undefined);
    editor.open('/notes.md', '# hi', 'markdown');
    await selectEngine('circo');
    editor.focus(undefined);
    await selectEngine('circo');
    expect(requests).toHaveLength(1);
    expect(editor.state.size).toBe(0);
  });

  it('warns if a remembered engine overrides the one in the file, and offers a fix', async () => {
    const document = await preview(NEATO_GRAPH);
    expect(warnings(document)).toEqual([]);
    await selectEngine('circo');
    const [warning] = warnings(document);
    expect(warning.message).toContain('declares engine "neato", but a remembered selection "circo"');
    expect(warning.range).toMatchObject({ line: 0, start: 3, end: 16 });

    const other = { code: 'something-else' };
    const fixes = editor.codeActions!.provideCodeActions(document, warning.range, { diagnostics: [other, warning] });
    expect(fixes.map(({ title, isPreferred }) => [title, isPreferred])).toEqual([['Clear remembered engine override', true]]);
    const { command, arguments: args } = fixes[0].command!;
    editor.run(command, ...args);
    await settle();
    expect(warnings(document)).toEqual([]);
    expect(engineUsed()).toBe('neato');
  });

  it('warns about files that are already open, and stops when they close', () => {
    const document = editor.open('/graphs/a.gv', NEATO_GRAPH);
    editor.state.set(`dot.engine:${document.uri}`, 'circo');
    start();
    expect(warnings(document)).toHaveLength(1);
    editor.close(document);
    expect(warnings(document)).toEqual([]);
  });

  it('can be cleared for the active file, a file without a preview or one that is closed', async () => {
    const document = editor.open('/graphs/a.gv', GRAPH);
    const closed = Uri.file('/graphs/closed.gv');
    editor.state.set(`dot.engine:${document.uri}`, 'circo');
    editor.state.set(`dot.engine:${closed}`, 'circo');
    editor.run('dot.clearEngineOverride');
    editor.run('dot.clearEngineOverride', closed);
    editor.focus(undefined);
    editor.run('dot.clearEngineOverride');
    await settle();
    expect(editor.state.size).toBe(0);
    expect(requests).toEqual([]);
  });
});

describe('the explorer', () => {
  const explorers = () => editor.panels.filter(({ viewType }) => viewType === 'dot.explorer');
  const LARGE = `graph { a [label="${'x'.repeat(LARGE_FILE_BYTES)}"] }`;
  const explore = async (...args: unknown[]) => {
    editor.run(EXPLORE, ...args);
    await settle();
  };

  it('opens the active file, with only its own scripts', async () => {
    start();
    editor.open('/graphs/a.gv', GRAPH);
    await explore();
    const [panel] = explorers();
    expect(panel.title).toBe('Explore a.gv');
    expect(panel.options).toMatchObject({ enableScripts: true, localResourceRoots: [Uri.file('/extension/dist')] });
    expect(panel.html).toContain('https://webview.test/extension/dist/explorer.js');
  });

  it('opens the file of the active preview, whatever address the title bar gives', async () => {
    start();
    await preview();
    editor.focus(undefined);
    editor.panels[0].active = true;
    await explore(Uri.file('webview-panel'));
    expect(explorers().map(({ title }) => title)).toEqual(['Explore a.gv']);
  });

  it('remembers the corner of the controls after a restart', async () => {
    start();
    editor.open('/graphs/a.gv', GRAPH);
    await explore();
    explorers()[0].received.fire({ type: 'controls-moved', corner: 'top-left' });
    context.subscriptions.forEach((subscription) => subscription.dispose());
    start();
    await explore();
    explorers()[1].received.fire({ type: 'ready' });
    await settle();
    expect(explorers()[1].posted).toMatchObject([{ type: 'open', controlsCorner: 'top-left' }]);
  });

  it('does nothing without a file', async () => {
    start();
    await explore();
    expect(editor.panels).toEqual([]);
    expect(editor.notices).toEqual([]);
  });

  it.each([
    ['a file over 50 MB', 51 * 1024 * 1024, 'VS Code does not share files over 50 MB'],
    ['a file that cannot be read', 10, 'could not open this file: File not found'],
    ['a missing file', undefined, 'could not open this file: File not found'],
  ])('explains why it cannot open %s', async (_, size, reason) => {
    start();
    editor.activeTabFile = Uri.file('/graphs/a.gv');
    editor.unreadable.set(editor.activeTabFile.toString(), size);
    await explore();
    expect(editor.notices).toEqual([expect.stringContaining(reason)]);
    expect(explorers()).toEqual([]);
  });

  it('is offered once for a large file, and opens from the offer', async () => {
    editor.answer = 'Open in Explorer';
    const document = editor.open('/graphs/a.gv', LARGE);
    start();
    await settle();
    expect(editor.notices).toEqual([expect.stringContaining('This graph is large')]);
    expect(explorers()).toHaveLength(1);
    editor.focus(undefined);
    editor.focus(document);
    expect(editor.notices).toHaveLength(1);
  });

  it('is not opened if the offer is ignored', async () => {
    start();
    editor.open('/graphs/a.gv', LARGE);
    await settle();
    expect(editor.notices).toHaveLength(1);
    expect(explorers()).toEqual([]);
  });

  it('is offered once when a preview runs out of time', async () => {
    start();
    render = async () => ({ error: 'too slow', timedOut: true });
    await preview();
    await preview();
    expect(editor.notices).toEqual([expect.stringContaining('The preview ran out of time')]);
  });

  it('reads the unsaved text, and tells tests, and only tests, what its page says', async () => {
    expect(start()).not.toHaveProperty('explorer');
    const { explorer } = start('Test');
    const seen: unknown[] = [];
    explorer!.onMessage((message) => seen.push(message));
    const document = editor.open('/graphs/a.gv', GRAPH);
    await explore(document.uri);
    const read = vi.spyOn(document, 'getText');
    explorers()[0].received.fire({ type: 'ready' });
    await settle();
    expect(seen).toEqual([{ type: 'ready' }]);
    expect(read).toHaveBeenCalledTimes(1);
  });

  describe('the engine', () => {
    /** Opens the explorer on a file, which asks for a layout if it has no positions. */
    async function exploreFile(needsLayout: boolean) {
      const run = vi.fn(() => new Promise<Uint8Array>(() => {}));
      vi.mocked(createLayoutService).mockReturnValue({ run, dispose: vi.fn() });
      start();
      const document = editor.open('/graphs/a.gv', NEATO_GRAPH);
      await explore();
      const [panel] = explorers();
      const send = async (message: unknown) => {
        panel.received.fire(message);
        await settle();
      };
      await send({ type: 'ready' });
      if (needsLayout) await send({ type: 'lay-out', layout: 1 });
      return { document, panel, run, send };
    }
    const focusExplorer = (panel: { active: boolean }) => {
      editor.focus(undefined);
      panel.active = true;
    };

    it('is the one the preview uses', async () => {
      const { run } = await exploreFile(true);
      expect(run).toHaveBeenCalledWith(expect.objectContaining({ engine: 'neato' }), expect.any(AbortSignal));
    });

    it('can be picked from the explorer, which lays the file out again without opening a preview', async () => {
      const { panel, run, send } = await exploreFile(true);
      focusExplorer(panel);
      await selectEngine('circo');
      await send({ type: 'lay-out', layout: 2 });
      expect(run).toHaveBeenLastCalledWith(expect.objectContaining({ engine: 'circo' }), expect.any(AbortSignal));
      expect(editor.panels).toEqual([panel]);
      expect(editor.notices).toEqual([]);
    });

    it('changes nothing if none is picked', async () => {
      const { panel } = await exploreFile(true);
      focusExplorer(panel);
      await selectEngine(undefined);
      expect(panel.posted).toHaveLength(1);
    });

    it('updates an open preview too, and the explorer when picked from the editor or cleared', async () => {
      const { document, panel } = await exploreFile(true);
      await selectEngine('circo');
      expect(requests.map(({ engine }) => engine)).toEqual(['circo']);
      expect(panel.posted).toHaveLength(2);
      await panel.received.fire({ type: 'lay-out', layout: 2 });
      editor.run('dot.clearEngineOverride', document.uri);
      await settle();
      expect(panel.posted).toHaveLength(3);
      await panel.received.fire({ type: 'lay-out', layout: 3 });
      focusExplorer(panel);
      await selectEngine('fdp');
      expect(requests.map(({ engine }) => engine)).toEqual(['circo', 'neato', 'fdp']);
    });

    it('leaves a file with its own positions alone, and says so', async () => {
      const { panel } = await exploreFile(false);
      focusExplorer(panel);
      await selectEngine('circo');
      expect(panel.posted).toHaveLength(1);
      expect(editor.notices).toEqual([expect.stringContaining('has its own positions')]);
    });
  });

  it('closes its panels when the extension stops', async () => {
    start();
    editor.open('/graphs/a.gv', GRAPH);
    await explore();
    context.subscriptions.forEach((item) => item.dispose());
    expect(explorers()[0].isDisposed).toBe(true);
    expect(editor.commands.size).toBe(0);
  });
});

it('draws graphs in the Markdown preview, following the settings as they change', () => {
  const md = start().extendMarkdownIt(new MarkdownIt());
  const draw = () => md.render('```dot\ngraph { a -- b }\n```');
  expect(draw()).toContain('stroke="black"');
  editor.settings = { 'dot.preview.useCurrentColor': true };
  expect(draw()).toContain('stroke="currentColor"');
});
