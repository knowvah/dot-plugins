// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { closeSync, ftruncateSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { after, afterEach, before, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { generateMesh } from '../../../explorer/test/helpers/generate.js';
import { dataUri, pngOf, svgOf } from '../../../explorer/test/helpers/images.js';
import type { FromWebview } from '../../src/explorer-protocol.js';
import type { DotExtensionApi } from '../../src/extension.js';
import { focusWindow, inWebview, inWorkbench, pressShortcut, until } from './devtools.js';

const FOLDER = process.env.DOT_TEST_FILES!;
const COMMAND = 'dot.openInExplorer';
const MARKUP = '<img src=x onerror=alert(1)>';
const SMALL = `graph { a [pos="0,0", label="${MARKUP}"]; b [pos="50,50"]; a -- b }`;
/** Over 500 KB, so it is offered. */
const LARGE_NODES = 10_000;
/** Without positions, `dot` takes far longer than a test to lay this out. */
const SLOW_LAYOUT_NODES = 4000;
/** Takes seconds to parse, so the panel can be closed first. */
const SLOW_NODES = 60_000;

type Results = Extract<FromWebview, { type: 'result' }>['result'];

let messages: FromWebview[] = [];
let listener: vscode.Disposable;
let files = 0;

/** A new file each time, because the offers remember files. */
function writeGraph(text: string): vscode.Uri {
  const path = join(FOLDER, `graph-${++files}.gv`);
  writeFileSync(path, text);
  return vscode.Uri.file(path);
}

const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const results = (): Results[] => messages.flatMap((message) => (message.type === 'result' ? [message.result] : []));
const nextResult = (count = 1) => until(`result ${count}`, () => results()[count - 1]);
const tabs = (kind: string) =>
  vscode.window.tabGroups.all.flatMap((group) => group.tabs).filter(({ input }) =>
    input instanceof vscode.TabInputWebview && input.viewType.endsWith(kind));
/** Offers and errors show as notifications. */
const notifications = () =>
  inWorkbench<string[]>('the window', `
    return [...document.querySelectorAll('.notification-list-item')].map((item) => item.textContent);`);
const notification = (text: string) =>
  until(`the notification "${text}"`, async () => (await notifications()).find((shown) => shown.includes(text)));
const acceptOffer = () =>
  inWorkbench<boolean>('the offer', `
    const buttons = [...document.querySelectorAll('.notification-list-item .monaco-button')];
    const button = buttons.find((item) => item.textContent === 'Open in Explorer');
    button?.click();
    return button ? true : undefined;`);

/** What the DOT Explorer output channel has written in this session. */
function readExplorerLog(): string {
  const folder = join(FOLDER, 'u/logs'); // `launch.mts` puts VS Code's own files in `u`.
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((path) => path.endsWith('DOT Explorer.log'));
  return files.map((path) => readFileSync(join(folder, path), 'utf8')).join('');
}

async function explore(text: string): Promise<vscode.Uri> {
  const file = writeGraph(text);
  await vscode.window.showTextDocument(file);
  await vscode.commands.executeCommand(COMMAND);
  return file;
}

/** Restores the usual state after each test. */
async function closeEverything(): Promise<void> {
  await vscode.commands.executeCommand('notifications.clearAll');
  await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
}

describe('preview in VS Code', () => {
  /** The names of the nodes drawn. */
  const drawn = (name: string) =>
    inWebview<string>(`a preview with ${name}`, `
      const names = [...page.querySelectorAll('svg .node text')].map((node) => node.textContent).join(' ');
      return names.includes('${name}') ? names : undefined;`);
  const typeAtEnd = async (document: vscode.TextDocument, text: string) => {
    const edit = new vscode.WorkspaceEdit();
    edit.insert(document.uri, document.positionAt(document.getText().lastIndexOf('}')), text);
    await vscode.workspace.applyEdit(edit);
  };
  afterEach(closeEverything);

  it('draws the file beside it, and follows edits', async () => {
    const { document } = await vscode.window.showTextDocument(writeGraph('graph { first }'));
    await vscode.commands.executeCommand('dot.showPreview');
    assert.equal(await drawn('first'), 'first');
    assert.equal(vscode.window.tabGroups.all.length, 2);
    await typeAtEnd(document, '; second ');
    assert.equal(await drawn('second'), 'first second');
  });

  it('warns when the picked engine overrides the one in the file, and can undo it', async () => {
    const { document } = await vscode.window.showTextDocument(writeGraph('// engine: neato\ngraph { a }'));
    const warnings = () => vscode.languages.getDiagnostics(document.uri).filter(({ source }) => source === 'dot');
    const title = (text: string) =>
      until(`the title ${text}`, () => tabs('dot.preview').find(({ label }) => label.endsWith(text)));
    await vscode.commands.executeCommand('dot.showPreview');
    await title('(neato)');

    await vscode.commands.executeCommand('dot.selectEngine');
    await vscode.commands.executeCommand('workbench.action.acceptSelectedQuickOpenItem'); // The first: dot.
    const [warning] = await until('the warning', () => (warnings().length > 0 ? warnings() : undefined));
    await title('.gv');

    // VS Code answers with nothing if any extension registers fixes while it asks, as they do after a start.
    const { command } = await until('the fix', async () => {
      const fixes = await vscode.commands.executeCommand<vscode.CodeAction[]>(
        'vscode.executeCodeActionProvider', document.uri, warning!.range);
      return fixes.find((fix) => fix.title === 'Clear remembered engine override');
    });
    await vscode.commands.executeCommand(command!.command, ...command!.arguments!);
    await until('no warning', () => warnings().length === 0 || undefined);
    await title('(neato)');
  });
});

describe('explorer in VS Code', () => {
  before(async () => {
    const extension = vscode.extensions.getExtension<DotExtensionApi>('knowvah.dot-vscode')!;
    const { explorer } = await extension.activate();
    listener = explorer!.onMessage((message) => messages.push(message));
  });
  after(() => listener.dispose());
  afterEach(async () => {
    const problems = messages.filter(({ type }) => type === 'violation' || type === 'failed');
    messages = [];
    await closeEverything();
    assert.deepEqual(problems, []);
  });

  it('opens the active file in the current column', async () => {
    await explore(SMALL);
    assert.deepEqual(await nextResult(), { status: 'ready', nodes: 2, edges: 1 });
    assert.equal(vscode.window.tabGroups.all.length, 1);
    assert.equal(tabs('dot.explorer')[0].isActive, true);
  });

  it('opens from the button in the title bar of the preview', async () => {
    await vscode.window.showTextDocument(writeGraph(SMALL));
    await vscode.commands.executeCommand('dot.showPreview');
    await vscode.commands.executeCommand('workbench.action.focusNextGroup');
    await inWorkbench('the button', `
      const button = document.querySelector('.editor-group-container.active .editor-actions a[aria-label^="Open in Explorer"]');
      button?.click();
      return button ? true : undefined;`);
    assert.deepEqual(await nextResult(), { status: 'ready', nodes: 2, edges: 1 });
    assert.equal(tabs('dot.explorer')[0].isActive, true);
  });

  it('keeps one panel per file', async () => {
    const file = await explore(SMALL);
    await nextResult();
    await vscode.window.showTextDocument(file);
    await vscode.commands.executeCommand(COMMAND);
    await until('the panel to be active again', () => tabs('dot.explorer')[0].isActive || undefined);
    assert.equal(tabs('dot.explorer').length, 1);
    assert.equal(results().length, 1);
  });

  it('shows names from the file as text, never as HTML', async () => {
    await explore(SMALL);
    await nextResult();
    const page = await inWebview('the graph', `
      return page.querySelector('#stage canvas') && { images: page.querySelectorAll('img').length };`);
    assert.deepEqual(page, { images: 0 });
  });

  it('draws images that are in the file, which its content policy allows', async () => {
    const step = (x: number, name: string) => `I ${x - 30} -30 60 60 9 -${name} `;
    const node = (name: string, x: number, image: string) => `${name} [pos="${x},0", width=1, height=1, _draw_="${step(x, image)}"];`;
    await explore(`graph { graph [_image_0_="${dataUri('image/png', pngOf(8, 8, [255, 0, 0, 255]))}",
      _image_1_="${dataUri('image/svg+xml', Buffer.from(svgOf('<rect width="20" height="10" fill="#00f"/>')))}"];
      ${node('png', 0, '_image_0_')} ${node('svg', 100, '_image_1_')} }`);
    await nextResult();
    await inWebview('both images', `
      const canvas = page.querySelector('#stage canvas[data-layer="exact"]');
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const has = (part) => data.some((value, i) => i % 4 === part && value > 200 && data[i - part + 3] > 200);
      return has(0) && has(2) ? true : undefined;`);
  });

  it('shows a bar after an edit, and parses again only on Reload', async () => {
    const file = await explore(SMALL);
    await nextResult();
    const edit = new vscode.WorkspaceEdit();
    edit.insert(file, new vscode.Position(0, SMALL.length - 1), '; c [pos="9,9"] ');
    await vscode.workspace.applyEdit(edit);
    await inWebview('the bar', `return page.getElementById('changed').hidden ? undefined : true;`);
    assert.equal(results().length, 1);
    await inWebview('Reload', `page.getElementById('reload').click(); return true;`);
    assert.deepEqual(await nextResult(2), { status: 'ready', nodes: 3, edges: 1 });
    await inWebview('no bar', `return page.getElementById('changed').hidden || undefined;`);
  });

  it('opens its own search with the usual shortcut', async () => {
    await focusWindow();
    await explore(SMALL);
    await nextResult();
    await pressShortcut('f');
    const focused = await inWebview<string>('the search box', `
      return page.querySelector('[role="search"]').hidden ? undefined : page.activeElement.getAttribute('aria-label');`);
    assert.equal(focused, 'Search nodes');
  });

  it('keeps detail around one node with Focus, and shows the whole graph again', async () => {
    await explore(generateMesh(400, 1));
    await nextResult();
    const focusButton = `const button = page.querySelector('[aria-label^="Focus"]');`;
    /** What is drawn once Focus is on or off and nothing is being worked out. */
    const picture = (isOn: boolean, not = '') => inWebview<string>(`Focus ${isOn ? 'on' : 'off'}`, `
      ${focusButton}
      const isBusy = page.querySelector('#stage [tabindex="0"]').style.cursor !== '';
      const drawn = page.querySelector('#stage canvas[data-layer="exact"]').toDataURL();
      return !isBusy && button.getAttribute('aria-pressed') === '${isOn}' && drawn !== '${not}' ? drawn : undefined;`);
    const press = () => inWebview('the Focus button', `${focusButton} button.click(); return true;`);
    const whole = await picture(false);
    await press();
    const focused = await picture(true, whole);
    await press();
    await picture(false, focused);
  });

  it('repeats the search on Reload, and logs nothing searched or shown', async () => {
    const [secret, added] = ['secret-host', 'secret-added'];
    const file = await explore(`graph { a [pos="0,0", HOST="${secret}"]; b [pos="50,50"] }`);
    await nextResult();
    const matches = (count: number) => inWebview<string>(`${count} matches`, `
      const rows = page.querySelectorAll('[role="option"]');
      return rows.length === ${count} ? [...rows].map((row) => row.textContent).join(' ') : undefined;`);
    await inWebview('the box', `
      page.querySelector('#stage button').click();
      const input = page.querySelector('#stage input');
      input.value = 'secret';
      input.dispatchEvent(new InputEvent('input'));
      return true;`);
    assert.equal(await matches(1), 'a');
    await inWebview('a match', `page.querySelector('[role="option"]').click(); return true;`);
    await inWebview('its details', `return page.querySelector('dl')?.textContent.includes('${secret}') || undefined;`);

    const edit = new vscode.WorkspaceEdit();
    edit.insert(file, new vscode.Position(0, 8), `c [pos="9,9", HOST="${added}"]; `);
    await vscode.workspace.applyEdit(edit);
    await inWebview('Reload', `
      if (page.getElementById('changed').hidden) return undefined;
      page.getElementById('reload').click();
      return true;`);
    assert.equal((await nextResult(2)).status, 'ready');
    assert.equal(await matches(2), 'c a');

    const log = await until('the log', () => {
      const text = readExplorerLog();
      return text.includes(`${basename(file.path)}: ready, 3 nodes`) ? text : undefined;
    });
    assert.doesNotMatch(log + JSON.stringify(messages), /secret/);
  });

  it('keeps the on-screen controls where the user put them, for the next file', async () => {
    const corner = (move: boolean) => inWebview<string>('the controls', `
      const handle = page.querySelector('[aria-label^="Move these controls"]');
      if (${move}) handle?.click();
      return handle?.getAttribute('aria-label').split('at the ')[1];`);
    await explore(SMALL);
    await nextResult();
    assert.equal(await corner(false), 'bottom right.');
    assert.equal(await corner(true), 'bottom left.');
    await until('the report', () => messages.find(({ type }) => type === 'controls-moved'));
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    await explore(SMALL);
    await nextResult(2);
    assert.equal(await corner(false), 'bottom left.');
    for (let i = 0; i < 3; i++) await corner(true); // Back to where the next test expects them.
  });

  describe('a file without positions', () => {
    const withoutPositions = (nodes: number) => generateMesh(nodes, 1).replace(/pos="[^"]*", /g, '');
    const title = (text: string) =>
      until(`the title ${text}`, () => tabs('dot.explorer').find(({ label }) => label.endsWith(text)));
    // Only this copy's: the developer's own VS Code may be running a layout too.
    const layoutProcess = join(vscode.extensions.getExtension('knowvah.dot-vscode')!.extensionPath, 'dist/layout-process.js');
    const layoutProcesses = () =>
      spawnSync('pgrep', ['-f', layoutProcess], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).length;
    const startSlowLayout = async () => {
      await explore(withoutPositions(SLOW_LAYOUT_NODES));
      await inWebview('the layout', `return page.getElementById('stage').textContent.includes('Laying out') || undefined;`);
      await until('its process', () => layoutProcesses() === 1 || undefined);
    };
    /** The roadmap allows one second. The rest is for finding out. */
    const processesEnd = async () => {
      await settle(1000);
      assert.equal(layoutProcesses(), 0);
    };

    it('is laid out with its engine, and again after another is picked in the explorer', async () => {
      const file = await explore('// engine: neato\ngraph { a -- b -- c [label=link]; secret_node }');
      assert.deepEqual(await nextResult(), { status: 'ready', nodes: 4, edges: 2 });
      await title('(neato)');
      await vscode.commands.executeCommand('dot.selectEngine');
      await inWorkbench('the engines', `
        const list = document.querySelector('.quick-input-widget');
        return list && list.style.display !== 'none' && list.textContent.includes('neato') || undefined;`);
      await vscode.commands.executeCommand('workbench.action.acceptSelectedQuickOpenItem'); // The first: dot.
      assert.deepEqual(await nextResult(2), { status: 'ready', nodes: 4, edges: 2 });
      await title('(dot)');
      assert.equal(tabs('dot.preview').length, 0);
      const log = await until('the log', () => {
        const text = readExplorerLog();
        return text.includes(`${basename(file.path)}: laid out with dot in`) ? text : undefined;
      });
      assert.doesNotMatch(log, /secret_node/);
      await processesEnd();
    });

    it('is drawn as in the preview, not as a plain oval', async () => {
      await explore('digraph { a [shape=box, style=filled, fillcolor="#ff0000", label="", width=3, height=3] }');
      await nextResult();
      // In a square corner of the box, where an oval of that size would have nothing.
      const red = await inWebview<number>('the drawing', `
        const canvas = page.querySelector('#stage canvas[data-layer="exact"]');
        const { width, height } = canvas;
        const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
        const isRed = (x, y) => { const i = 4 * (y * width + x); return data[i] > 200 && data[i + 1] < 50 && data[i + 3] > 200; };
        let [left, right, top, bottom, count] = [width, 0, height, 0, 0];
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (isRed(x, y)) {
          count++;
          [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
        }
        return count === 0 ? undefined : count / ((right - left + 1) * (bottom - top + 1));`);
      assert.ok(red > 0.95, `${red} of the box is red`); // An oval would fill 0.79.
    });

    it('can be cancelled while it is laid out, and started again', async () => {
      await startSlowLayout();
      await inWebview('Cancel', `
        const button = [...page.querySelectorAll('#stage button')].find((item) => item.textContent === 'Cancel');
        button?.click();
        return button ? true : undefined;`);
      assert.deepEqual(await nextResult(), { status: 'cancelled' });
      await processesEnd();
      await inWebview('Reload', `
        if (!page.getElementById('changed').textContent.includes('Layout cancelled')) return undefined;
        page.getElementById('reload').click();
        return true;`);
      await until('a new process', () => layoutProcesses() === 1 || undefined);
    });

    it('stops its layout when the explorer closes', async () => {
      await startSlowLayout();
      await vscode.window.tabGroups.close(tabs('dot.explorer'));
      await processesEnd();
    });
  });

  it('offers a large file once', async () => {
    const file = writeGraph(generateMesh(LARGE_NODES, 1));
    await vscode.window.showTextDocument(file);
    await acceptOffer();
    assert.equal((await nextResult()).status, 'ready');
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    await vscode.window.showTextDocument(file);
    await settle(1000);
    // Only ours: VS Code may show notifications of its own.
    const offers = (await notifications()).filter((text) => text.includes('Open in Explorer'));
    assert.deepEqual(offers, []);
  });

  it('offers the explorer when the preview times out, and leaves the preview without scripts', async () => {
    const preview = vscode.workspace.getConfiguration('dot.preview');
    await preview.update('renderTimeoutSeconds', 1, vscode.ConfigurationTarget.Global);
    try {
      await vscode.window.showTextDocument(writeGraph(generateMesh(3000, 1)));
      await vscode.commands.executeCommand('dot.showPreview');
      await notification('The preview ran out of time');
      const page = await inWebview<{ policy: string; sandbox: string }>('the preview', `
        const policy = page.querySelector('meta[http-equiv]')?.content;
        return page.querySelector('.error') && { policy, sandbox: frame.getAttribute('sandbox') };`);
      assert.match(page.policy, /^default-src 'none'; style-src \S+.* 'unsafe-inline'; img-src \S+.* data:$/);
      assert.doesNotMatch(page.sandbox, /allow-scripts/);
      await acceptOffer();
      assert.equal((await nextResult()).status, 'ready');
    } finally {
      await preview.update('renderTimeoutSeconds', undefined, vscode.ConfigurationTarget.Global);
    }
  });

  it('can be closed while parsing, and opened again', async () => {
    const file = writeGraph(generateMesh(SLOW_NODES, 1));
    await vscode.commands.executeCommand(COMMAND, file);
    await inWebview('parsing', `return page.getElementById('stage').textContent.startsWith('Parsing') || undefined;`);
    await vscode.window.tabGroups.close(tabs('dot.explorer'));
    await settle(1000);
    assert.deepEqual(results(), []);
    await vscode.commands.executeCommand(COMMAND, file);
    assert.equal((await nextResult()).status, 'ready');
  });

  it('says why a file over 50 MB cannot be opened', async () => {
    const file = writeGraph('');
    const handle = openSync(file.fsPath, 'r+');
    ftruncateSync(handle, 51 * 1024 * 1024);
    closeSync(handle);
    await vscode.commands.executeCommand(COMMAND, file);
    await notification('VS Code does not share files over 50 MB with extensions');
    assert.equal(tabs('dot.explorer').length, 0);
  });

  it('reports anything its content policy blocks', async () => {
    await explore(SMALL);
    await nextResult();
    await inWebview('the page', `page.body.append(Object.assign(page.createElement('img'), { src: 'data:,x' })); return true;`);
    const violation = await until('the report', () => messages.find(({ type }) => type === 'violation'));
    assert.deepEqual(violation, { type: 'violation', directive: 'img-src', blocked: 'data' });
    // This one was on purpose. Any other fails the test, in afterEach.
    messages = messages.filter((message) => message !== violation);
  });
});

describe('language features in VS Code', () => {
  const WRONG_OPERATOR = 'digraph { a -- b }';
  const SOURCE = 'dot-language';
  const run = <T>(command: string, ...args: unknown[]) => vscode.commands.executeCommand<T>(command, ...args);
  const open = async (text: string) => (await vscode.window.showTextDocument(writeGraph(text))).document;
  const at = (document: vscode.TextDocument, text: string, offset = 0) =>
    document.positionAt(document.getText().indexOf(text) + offset);
  const found = (document: vscode.TextDocument) =>
    vscode.languages.getDiagnostics(document.uri).filter(({ source }) => source === SOURCE);
  const findings = (document: vscode.TextDocument) =>
    until(`a ${SOURCE} diagnostic`, () => (found(document).length > 0 ? found(document) : undefined));
  afterEach(closeEverything);

  it('reports a wrong edge operator, and fixes it', async () => {
    const document = await open(WRONG_OPERATOR);
    const [finding] = await findings(document);
    assert.deepEqual([finding!.code, finding!.severity], ['edge-operator', vscode.DiagnosticSeverity.Error]);
    assert.equal(document.getText(finding!.range), '--');
    const actions = await run<vscode.CodeAction[]>('vscode.executeCodeActionProvider', document.uri, finding!.range);
    const fix = actions.find(({ title }) => title === 'Change to "->"');
    await vscode.workspace.applyEdit(fix!.edit!);
    assert.equal(document.getText(), 'digraph { a -> b }');
    await until('no diagnostic', () => found(document).length === 0 || undefined);
  });

  it('completes the shapes after shape=, and names colours as colours', async () => {
    const document = await open('digraph { a [shape=, color=] }');
    const ask = (after: string) =>
      run<vscode.CompletionList>('vscode.executeCompletionItemProvider', document.uri, at(document, after, after.length));
    const shapes = (await ask('shape=')).items.filter(({ kind }) => kind === vscode.CompletionItemKind.EnumMember);
    assert.equal(shapes.length, 63);
    assert.ok(shapes.some(({ label }) => label === 'box'));
    const red = (await ask('color=')).items.find(({ label }) => label === 'red');
    assert.deepEqual([red?.kind, red?.detail], [vscode.CompletionItemKind.Color, '#ff0000']);
  });

  it('lists the graph, its cluster and its nodes as symbols, and folds the blocks', async () => {
    const document = await open('digraph G {\n  subgraph cluster_a {\n    x\n  }\n  z\n}\n');
    const [graph] = await run<vscode.DocumentSymbol[]>('vscode.executeDocumentSymbolProvider', document.uri);
    const { Module, Namespace, Variable } = vscode.SymbolKind;
    assert.deepEqual([graph!.name, graph!.kind], ['G', Module]);
    assert.deepEqual(graph!.children.map(({ name, kind }) => [name, kind]), [['cluster_a', Namespace], ['z', Variable]]);
    const folds = await run<vscode.FoldingRange[]>('vscode.executeFoldingRangeProvider', document.uri);
    assert.deepEqual(folds.map(({ start, end }) => [start, end]), [[0, 4], [1, 2]]);
  });

  it('shows the facts of an attribute on hover, with a link to the docs', async () => {
    const document = await open('digraph { rankdir=LR }');
    const [hover] = await run<vscode.Hover[]>('vscode.executeHoverProvider', document.uri, at(document, 'rankdir', 2));
    const text = hover!.contents.map((part) => (typeof part === 'string' ? part : part.value)).join('\n');
    assert.match(text, /\*\*Values:\*\* TB, LR, BT, RL/);
    assert.match(text, /\(https:\/\/dot-engine\.knowvah\.com\/(\w+\/)?docs\/direction#rankdir\)/);
  });

  it('finds every use of a node, and renames them all', async () => {
    const document = await open('digraph {\n  a -> b\n  b -> a\n  a [color=red]\n}\n');
    const second = at(document, 'b -> a', 5);
    const [definition] = await run<vscode.Location[]>('vscode.executeDefinitionProvider', document.uri, second);
    assert.deepEqual([definition!.range.start.line, definition!.range.start.character], [1, 2]);
    const references = await run<vscode.Location[]>('vscode.executeReferenceProvider', document.uri, second);
    assert.deepEqual(references.map(({ range }) => range.start.line), [1, 2, 3]);
    const edit = await run<vscode.WorkspaceEdit>('vscode.executeDocumentRenameProvider', document.uri, second, 'my node');
    await vscode.workspace.applyEdit(edit);
    assert.equal(document.getText(), 'digraph {\n  "my node" -> b\n  b -> "my node"\n  "my node" [color=red]\n}\n');
  });

  it('shows a swatch for a colour, and writes a picked colour in quotes', async () => {
    const document = await open('digraph { a [color=red] }');
    const [swatch] = await run<vscode.ColorInformation[]>('vscode.executeDocumentColorProvider', document.uri);
    assert.deepEqual([document.getText(swatch!.range), swatch!.color], ['red', new vscode.Color(1, 0, 0, 1)]);
    const where = { uri: document.uri, range: swatch!.range };
    const picked = new vscode.Color(0, 0, 1, 0.5);
    const [choice] = await run<vscode.ColorPresentation[]>('vscode.executeColorPresentationProvider', picked, where);
    assert.equal(choice!.textEdit!.newText, '"#0000ff80"');
  });
});
