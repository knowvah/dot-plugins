// SPDX-License-Identifier: MIT
/** One explorer panel per file. Takes what it needs from VS Code as an argument, so tests run without it. */
import { posix } from 'node:path';
import type * as vscode from 'vscode';
import type { FromWebview, OpenSummary, ToWebview } from './explorer-protocol.js';

export interface ExplorerHost {
  /** A new panel in the current column, with the explorer's page in it. */
  createPanel(title: string): vscode.WebviewPanel;
  /** The document's current text, unsaved edits included. */
  read(file: vscode.Uri): Promise<string>;
  /** Must never be given file contents. */
  log: { info(line: string): void; error(line: string): void };
  /** Sees each message from an open panel. For tests. */
  observe?(message: FromWebview): void;
}

export interface ExplorerPanels extends vscode.Disposable {
  open(file: vscode.Uri): void;
  changed(event: vscode.TextDocumentChangeEvent): void;
}

const nameOf = (file: vscode.Uri) => posix.basename(file.path);

function describeResult(result: OpenSummary): string {
  switch (result.status) {
    case 'ready':
      return `ready, ${result.nodes} nodes, ${result.edges} edges`;
    case 'needs-layout':
      return `needs a layout, ${result.positioned} of ${result.nodes} nodes have positions`;
    case 'error':
      return result.line === undefined ? 'error, see the panel' : `error, line ${result.line}, column ${result.column}`;
    case 'cancelled':
      return 'cancelled';
  }
}

type Report = Exclude<FromWebview, { type: 'ready' | 'reload' | 'received' }>;

function logMessage(log: ExplorerHost['log'], name: string, message: Report): void {
  switch (message.type) {
    case 'result': {
      const line = `${name}: ${describeResult(message.result)}`;
      return message.result.status === 'error' ? log.error(line) : log.info(line);
    }
    case 'failed':
      return log.error(`${name}: ${message.message}`);
    case 'violation':
      return log.error(`${name}: the content policy blocked ${message.blocked} (${message.directive})`);
  }
}

export function createExplorerPanels({ createPanel, read, log, observe }: ExplorerHost): ExplorerPanels {
  const panels = new Map<string, vscode.WebviewPanel>();
  const sentAt = new WeakMap<vscode.WebviewPanel, number>();
  const isOpen = (file: vscode.Uri, panel: vscode.WebviewPanel) => panels.get(file.toString()) === panel;
  const post = (panel: vscode.WebviewPanel, message: ToWebview) => void panel.webview.postMessage(message);

  const send = async (file: vscode.Uri, panel: vscode.WebviewPanel): Promise<void> => {
    let text: string;
    try {
      text = await read(file);
    } catch (error) {
      log.error(`${nameOf(file)}: could not be read: ${(error as Error).message}`);
      return;
    }
    // The panel may have closed while the file was read.
    if (!isOpen(file, panel)) return;
    const { buffer: bytes } = new TextEncoder().encode(text);
    sentAt.set(panel, performance.now());
    post(panel, { type: 'open', bytes });
  };

  const logSending = (file: vscode.Uri, panel: vscode.WebviewPanel, byteLength: number): void => {
    const ms = performance.now() - sentAt.get(panel)!;
    log.info(`${nameOf(file)}: sent ${(byteLength / 1e6).toFixed(1)} MB in ${ms.toFixed(0)} ms`);
  };

  const receive = (file: vscode.Uri, panel: vscode.WebviewPanel, message: FromWebview): void => {
    if (!isOpen(file, panel)) return;
    observe?.(message);
    // `ready` comes again if VS Code reloads the page, such as when the panel moves to a new window.
    if (message.type === 'ready' || message.type === 'reload') void send(file, panel);
    else if (message.type === 'received') logSending(file, panel, message.byteLength);
    else logMessage(log, nameOf(file), message);
  };

  return {
    open(file) {
      const existing = panels.get(file.toString());
      if (existing) return existing.reveal();
      const panel = createPanel(`Explore ${nameOf(file)}`);
      panels.set(file.toString(), panel);
      panel.onDidDispose(() => panels.delete(file.toString()));
      panel.webview.onDidReceiveMessage((message: FromWebview) => receive(file, panel, message));
    },
    changed({ document, contentChanges }) {
      const panel = panels.get(document.uri.toString());
      // VS Code also sends this event, without changes, when a file is saved.
      if (panel && contentChanges.length > 0) post(panel, { type: 'changed' });
    },
    dispose: () => [...panels.values()].forEach((panel) => panel.dispose()),
  };
}
