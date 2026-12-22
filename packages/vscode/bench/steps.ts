// SPDX-License-Identifier: MIT
/** The parts of a benchmark run that are the same in a local and a remote VS Code. */
import * as vscode from 'vscode';
import { describeDisplay, followPath } from '../../explorer/bench/drive.js';
import { searchAndPick } from '../../explorer/bench/interact.js';
import { CLICKS, PATH_MS, SEARCHES, STEPS } from '../../explorer/bench/path.js';
import { frameStats } from '../../explorer/bench/report.js';
import type { FromWebview } from '../src/explorer-protocol.js';
import type { DotExtensionApi } from '../src/extension.js';
import { openExplorerPage } from './page.js';
import type { Graph } from './protocol.js';

const OPEN_TIMEOUT_MS = 60_000;

export async function explorerMessages(): Promise<vscode.Event<FromWebview>> {
  const extension = vscode.extensions.getExtension<DotExtensionApi>('knowvah.dot-vscode')!;
  const { explorer } = await extension.activate();
  return explorer!.onMessage;
}

/** Notes when each message arrived, and fails on any problem the page reports. */
function watchMessages(onMessage: vscode.Event<FromWebview>) {
  const arrived = new Map<FromWebview['type'], { at: number; message: FromWebview }>();
  const problems: string[] = [];
  const result = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The explorer did not finish in time')), OPEN_TIMEOUT_MS);
    onMessage((message) => {
      arrived.set(message.type, { at: performance.now(), message });
      if (message.type === 'failed' || message.type === 'violation') problems.push(JSON.stringify(message));
      if (message.type !== 'result') return;
      clearTimeout(timer);
      resolve();
    });
  });
  return { arrived, problems, result };
}

/** Times the command, as a user would wait for it: from running it to the first view. */
export async function openGraph({ file, nodes, edges }: Graph, onMessage: vscode.Event<FromWebview>) {
  const document = await vscode.window.showTextDocument(vscode.Uri.file(file));
  await vscode.commands.executeCommand('workbench.action.closeSidebar');
  await vscode.commands.executeCommand('workbench.action.closeAuxiliaryBar');
  await vscode.commands.executeCommand('notifications.clearAll');
  const { arrived, problems, result } = watchMessages(onMessage);
  const start = performance.now();
  await vscode.commands.executeCommand('dot.openInExplorer');
  await result;
  const shown = arrived.get('result')!;
  const expected = { type: 'result', result: { status: 'ready', nodes, edges } };
  if (JSON.stringify(shown.message) !== JSON.stringify(expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(shown.message)}`);
  }
  const received = arrived.get('received')!;
  return {
    document: document.document,
    problems,
    firstViewMs: shown.at - start,
    sendMs: received.at - arrived.get('ready')!.at,
    sentBytes: (received.message as { byteLength: number }).byteLength,
  };
}

export async function drive() {
  const page = await openExplorerPage();
  try {
    const display = await page.call(describeDisplay, undefined);
    if (/swiftshader|llvmpipe|software/i.test(display.gpu)) throw new Error(`VS Code is not using the GPU: ${display.gpu}`);
    const path = { steps: STEPS, durationMs: PATH_MS, focus: { x: 0.5, y: 0.5 } };
    const frames = frameStats(await page.call(followPath, path));
    const answers = await page.call(searchAndPick, { texts: SEARCHES, clicks: CLICKS });
    const highlighted = frameStats(await page.call(followPath, path));
    return { display, frames, interaction: { ...answers, ...highlighted } };
  } finally {
    page.close();
  }
}
