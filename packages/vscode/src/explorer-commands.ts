// SPDX-License-Identifier: MIT
/** Connects the explorer to VS Code: its command, its panels and the two offers. */
import type { ControlsCorner } from '@knowvah/dot-explorer';
import * as vscode from 'vscode';
import { createExplorerOffers } from './explorer-offer.js';
import { explorerPage } from './explorer-page.js';
import { createExplorerPanels } from './explorer-panel.js';
import type { FromWebview } from './explorer-protocol.js';
import { createLayoutService } from './layout-service.js';

const COMMAND = 'dot.openInExplorer';
const VIEW_TYPE = 'dot.explorer';
/** Where the user last put the explorer's on-screen controls. */
const CORNER_KEY = 'explorer.controlsCorner';
const OPEN_BUTTON = 'Open in Explorer';
const LARGE_FILE_OFFER = 'This graph is large, so its preview may be slow. The explorer is made for large graphs.';
const TIMEOUT_OFFER = 'The preview ran out of time. The explorer is made for large graphs, and gives their layout up to 2 hours.';
/** VS Code does not share larger files with extensions. It counts characters, so this is close, not exact. */
const MAX_SHARED_BYTES = 50 * 1024 * 1024;

export interface ExplorerFeature extends vscode.Disposable {
  /** Offers the explorer for a file whose preview timed out. */
  previewTimedOut(file: vscode.Uri): void;
  /** Lays an open file out again. False if it is not open here, or has positions of its own. */
  engineChanged(file: vscode.Uri): boolean;
  /** The file in the active explorer. */
  activeFile(): vscode.Uri | undefined;
  /** What open panels report. Only tests listen. */
  onMessage: vscode.Event<FromWebview>;
}

function createPanel(extensionUri: vscode.Uri, title: string): vscode.WebviewPanel {
  const dist = vscode.Uri.joinPath(extensionUri, 'dist');
  const panel = vscode.window.createWebviewPanel(VIEW_TYPE, title, vscode.ViewColumn.Active, {
    enableScripts: true,
    // Parsing a large file again on every tab switch would take seconds.
    retainContextWhenHidden: true,
    localResourceRoots: [dist],
  });
  const script = panel.webview.asWebviewUri(vscode.Uri.joinPath(dist, 'explorer.js'));
  panel.webview.html = explorerPage(script.toString());
  return panel;
}

/** The file in the active tab. For a file too large to share there is a tab, but no `activeTextEditor`. */
function activeFile(): vscode.Uri | undefined {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  return vscode.window.activeTextEditor?.document.uri ??
    (input instanceof vscode.TabInputText ? input.uri : undefined);
}

async function isTooLarge(file: vscode.Uri): Promise<boolean> {
  try {
    return (await vscode.workspace.fs.stat(file)).size > MAX_SHARED_BYTES;
  } catch {
    return false; // It cannot be read at all, which the caller reports.
  }
}

/** Opens the document, or tells the user why it cannot be shown. */
async function canOpen(file: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.openTextDocument(file);
    return true;
  } catch (error) {
    const reason = (await isTooLarge(file))
      ? 'VS Code does not share files over 50 MB with extensions, so the explorer cannot open this one.'
      : `The explorer could not open this file: ${(error as Error).message}`;
    void vscode.window.showErrorMessage(reason);
    return false;
  }
}

/** What the explorer needs of the extension's own context. */
export type ExplorerContext = Pick<vscode.ExtensionContext, 'extensionUri' | 'globalState'>;

/** What the explorer needs to know about the preview. */
export interface PreviewInfo {
  /** The layout engine it would use for a document. */
  engineOf(document: vscode.TextDocument): string;
  /** The file in the active preview. */
  activeFile(): vscode.Uri | undefined;
}

export function registerExplorer({ extensionUri, globalState }: ExplorerContext, preview: PreviewInfo): ExplorerFeature {
  const offers = createExplorerOffers();
  const log = vscode.window.createOutputChannel('DOT Explorer', { log: true });
  const messages = new vscode.EventEmitter<FromWebview>();
  const layouts = createLayoutService(vscode.Uri.joinPath(extensionUri, 'dist', 'layout-process.js').fsPath);
  const panels = createExplorerPanels({
    createPanel: (title) => createPanel(extensionUri, title),
    read: async (file) => (await vscode.workspace.openTextDocument(file)).getText(),
    layouts,
    engineOf: async (file) => preview.engineOf(await vscode.workspace.openTextDocument(file)),
    controls: {
      corner: () => globalState.get<ControlsCorner>(CORNER_KEY),
      keep: (corner) => void globalState.update(CORNER_KEY, corner),
    },
    log,
    observe: (message) => messages.fire(message),
  });

  const open = async (file = activeFile()): Promise<void> => {
    if (!file || !(await canOpen(file))) return;
    offers.opened(file.toString());
    panels.open(file);
  };
  const offer = async (file: vscode.Uri, text: string): Promise<void> => {
    if ((await vscode.window.showInformationMessage(text, OPEN_BUTTON)) === OPEN_BUTTON) await open(file);
  };
  const offerForSize = (editor: vscode.TextEditor | undefined): void => {
    if (editor?.document.languageId !== 'dot') return;
    const { document } = editor;
    const measure = () => Buffer.byteLength(document.getText());
    if (offers.forSize(document.uri.toString(), measure)) void offer(document.uri, LARGE_FILE_OFFER);
  };
  offerForSize(vscode.window.activeTextEditor);

  const subscriptions = vscode.Disposable.from(
    log,
    messages,
    panels,
    layouts,
    // The preview first: its title bar gives the command the address of the panel, not of the file.
    vscode.commands.registerCommand(COMMAND, (file?: vscode.Uri) => open(preview.activeFile() ?? file)),
    vscode.window.onDidChangeActiveTextEditor(offerForSize),
    vscode.workspace.onDidChangeTextDocument((event) => panels.changed(event)),
  );
  return {
    previewTimedOut(file) {
      if (offers.forTimeout(file.toString())) void offer(file, TIMEOUT_OFFER);
    },
    engineChanged: panels.engineChanged,
    activeFile: panels.active,
    onMessage: messages.event,
    dispose: () => subscriptions.dispose(),
  };
}
