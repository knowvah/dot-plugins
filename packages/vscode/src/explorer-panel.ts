// SPDX-License-Identifier: MIT
/** One explorer panel per file. Takes what it needs from VS Code as an argument, so tests run without it. */
import { posix } from 'node:path';
import type { ControlsCorner } from '@knowvah/dot-explorer';
import type * as vscode from 'vscode';
import { createPanelLayout, type PanelLayout } from './explorer-layout.js';
import type { FromWebview, OpenSummary, ToWebview } from './explorer-protocol.js';
import type { LayoutService } from './layout-service.js';

export interface ExplorerHost {
  /** A new panel in the current column, with the explorer's page in it. */
  createPanel(title: string): vscode.WebviewPanel;
  /** The document's current text, unsaved edits included. */
  read(file: vscode.Uri): Promise<string>;
  layouts: Pick<LayoutService, 'run'>;
  /** The layout engine for this file now. */
  engineOf(file: vscode.Uri): Promise<string>;
  /** Where the user last put the on-screen controls, for all files. */
  controls: { corner(): ControlsCorner | undefined; keep(corner: ControlsCorner): void };
  /** Must never be given file contents. */
  log: { info(line: string): void; error(line: string): void };
  /** Sees each message from an open panel. For tests. */
  observe?(message: FromWebview): void;
}

export interface ExplorerPanels extends vscode.Disposable {
  open(file: vscode.Uri): void;
  changed(event: vscode.TextDocumentChangeEvent): void;
  /** Lays the file out again if it needed it. False if it is not open here, or has positions of its own. */
  engineChanged(file: vscode.Uri): boolean;
  /** The file in the active panel. */
  active(): vscode.Uri | undefined;
}

interface OpenPanel {
  file: vscode.Uri;
  panel: vscode.WebviewPanel;
  layout: PanelLayout;
  sentAt: number;
}

const nameOf = (file: vscode.Uri) => posix.basename(file.path);
/** With the engine, if one placed the nodes. */
const titleOf = (file: vscode.Uri, engine?: string) => `Explore ${nameOf(file)}${engine ? ` (${engine})` : ''}`;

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

type Report = Extract<FromWebview, { type: 'result' | 'failed' | 'violation' }>;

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

export function createExplorerPanels(host: ExplorerHost): ExplorerPanels {
  const { read, log, observe } = host;
  const panels = new Map<string, OpenPanel>();
  const isOpen = (open: OpenPanel) => panels.get(open.file.toString()) === open;
  const post = ({ panel }: OpenPanel, message: ToWebview) => void panel.webview.postMessage(message);

  const send = async (open: OpenPanel): Promise<void> => {
    const { file, panel, layout } = open;
    let text: string;
    try {
      text = await read(file);
    } catch (error) {
      log.error(`${nameOf(file)}: could not be read: ${(error as Error).message}`);
      return;
    }
    // The panel may have closed while the file was read.
    if (!isOpen(open)) return;
    const bytes = new TextEncoder().encode(text);
    layout.setSource(bytes);
    panel.title = titleOf(file);
    open.sentAt = performance.now();
    post(open, { type: 'open', bytes: bytes.buffer, controlsCorner: host.controls.corner() });
  };

  const logSending = ({ file, sentAt }: OpenPanel, byteLength: number): void => {
    const ms = performance.now() - sentAt;
    log.info(`${nameOf(file)}: sent ${(byteLength / 1e6).toFixed(1)} MB in ${ms.toFixed(0)} ms`);
  };

  const receive = (open: OpenPanel, message: FromWebview): void => {
    if (!isOpen(open)) return;
    observe?.(message);
    switch (message.type) {
      // `ready` comes again if VS Code reloads the page, such as when the panel moves to a new window.
      case 'ready':
      case 'reload':
        return void send(open);
      case 'received':
        return logSending(open, message.byteLength);
      case 'lay-out':
      case 'cancel-layout':
        return open.layout.receive(message);
      case 'controls-moved':
        return host.controls.keep(message.corner);
      default:
        return logMessage(log, nameOf(open.file), message);
    }
  };

  const create = (file: vscode.Uri): void => {
    const panel = host.createPanel(titleOf(file));
    const layout = createPanelLayout({
      layouts: host.layouts,
      chooseEngine: () => host.engineOf(file),
      onEngine: (engine) => (panel.title = titleOf(file, engine)),
      post: (message) => post(open, message),
      log: {
        info: (line) => log.info(`${nameOf(file)}: ${line}`),
        error: (line) => log.error(`${nameOf(file)}: ${line}`),
      },
    });
    const open: OpenPanel = { file, panel, layout, sentAt: 0 };
    panels.set(file.toString(), open);
    panel.onDidDispose(() => {
      panels.delete(file.toString());
      layout.stop();
    });
    panel.webview.onDidReceiveMessage((message: FromWebview) => receive(open, message));
  };

  return {
    open(file) {
      const existing = panels.get(file.toString());
      if (existing) existing.panel.reveal();
      else create(file);
    },
    changed({ document, contentChanges }) {
      const open = panels.get(document.uri.toString());
      // VS Code also sends this event, without changes, when a file is saved.
      if (open && contentChanges.length > 0) post(open, { type: 'changed' });
    },
    engineChanged(file) {
      const open = panels.get(file.toString());
      if (!open?.layout.wasNeeded()) return false;
      void send(open);
      return true;
    },
    active: () => [...panels.values()].find(({ panel }) => panel.active)?.file,
    dispose: () => [...panels.values()].forEach(({ panel }) => panel.dispose()),
  };
}
