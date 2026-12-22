// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import { closeSync, ftruncateSync, openSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, afterEach, before, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { generateMesh } from '../../../explorer/test/helpers/generate.js';
import type { FromWebview } from '../../src/explorer-protocol.js';
import type { DotExtensionApi } from '../../src/extension.js';
import { inWebview, inWorkbench, until } from './devtools.js';

const FOLDER = process.env.DOT_TEST_FILES!;
const COMMAND = 'dot.openInExplorer';
const MARKUP = '<img src=x onerror=alert(1)>';
const SMALL = `graph { a [pos="0,0", label="${MARKUP}"]; b [pos="50,50"]; a -- b }`;
/** Over 500 KB, so it is offered. */
const LARGE_NODES = 10_000;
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
const notification = (text: string) =>
  inWorkbench<string>(`the notification "${text}"`, `
    const all = [...document.querySelectorAll('.notification-list-item')];
    return all.find((item) => item.textContent.includes(${JSON.stringify(text)}))?.textContent;`);
const acceptOffer = () =>
  inWorkbench<boolean>('the offer', `
    const buttons = [...document.querySelectorAll('.notification-list-item .monaco-button')];
    const button = buttons.find((item) => item.textContent === 'Open in Explorer');
    button?.click();
    return button ? true : undefined;`);

async function explore(text: string): Promise<vscode.Uri> {
  const file = writeGraph(text);
  await vscode.window.showTextDocument(file);
  await vscode.commands.executeCommand(COMMAND);
  return file;
}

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
    await vscode.commands.executeCommand('notifications.clearAll');
    await vscode.commands.executeCommand('workbench.action.revertAndCloseActiveEditor');
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    assert.deepEqual(problems, []);
  });

  it('opens the active file in the current column', async () => {
    await explore(SMALL);
    assert.deepEqual(await nextResult(), { status: 'ready', nodes: 2, edges: 1 });
    assert.equal(vscode.window.tabGroups.all.length, 1);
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

  it('offers a large file once', async () => {
    const file = writeGraph(generateMesh(LARGE_NODES, 1));
    await vscode.window.showTextDocument(file);
    await acceptOffer();
    assert.equal((await nextResult()).status, 'ready');
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
    await vscode.window.showTextDocument(file);
    await settle(1000);
    // Only ours: VS Code may show notifications of its own.
    const offers = await inWorkbench<string[]>('the window', `
      const all = [...document.querySelectorAll('.notification-list-item')].map((item) => item.textContent);
      return all.filter((text) => text.includes('Open in Explorer'));`);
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
