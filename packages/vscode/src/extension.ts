// SPDX-License-Identifier: MIT
/**
 * VS Code extension entry: wires the DOT preview `PreviewManager` to commands
 * and document events, registers the explorer and the language features, and contributes the DOT fence
 * renderer to the built-in Markdown preview. Syntax highlighting and language association are declarative
 * (`package.json` `contributes`).
 */
import type { MarkdownIt } from 'markdown-it';
import * as vscode from 'vscode';
import { registerExplorer, type ExplorerFeature } from './explorer-commands.js';
import {
  PreviewManager,
  chosenEngine,
  configuredDefaultEngine,
  configuredUseCurrentColor,
} from './preview-manager.js';
import { extendMarkdownIt } from './markdown.js';
import { registerLanguageFeatures } from './language/register.js';

/** The API VS Code reads from `activate()` to extend the Markdown preview. */
export interface DotExtensionApi {
  extendMarkdownIt(md: MarkdownIt): MarkdownIt;
  /** Only when VS Code runs this extension's tests. */
  explorer?: ExplorerFeature;
}

const OWN_POSITIONS = 'This file has its own positions, so the explorer keeps them. The preview uses the engine you picked.';

/** Asks for the engine of the file in the active explorer or editor, and lays it out again where it is open. */
async function selectEngine(manager: PreviewManager, explorer: ExplorerFeature): Promise<void> {
  const explored = explorer.activeFile();
  const doc = explored
    ? await vscode.workspace.openTextDocument(explored)
    : vscode.window.activeTextEditor?.document;
  if (doc === undefined || (!explored && doc.languageId !== 'dot')) return;
  if (!(await manager.selectEngine(doc))) return;
  const laidOut = explorer.engineChanged(doc.uri);
  if (!explored) return manager.showPreview(doc);
  manager.refresh(doc);
  if (!laidOut) void vscode.window.showInformationMessage(OWN_POSITIONS);
}

async function clearEngine(manager: PreviewManager, explorer: ExplorerFeature, uri?: vscode.Uri): Promise<void> {
  const file = uri ?? vscode.window.activeTextEditor?.document.uri;
  if (file === undefined) return;
  await manager.clearOverride(file);
  explorer.engineChanged(file);
}

export function activate(context: vscode.ExtensionContext): DotExtensionApi {
  const workerPath = vscode.Uri.joinPath(
    context.extensionUri,
    'dist',
    'render-worker.js',
  ).fsPath;
  const explorer: ExplorerFeature = registerExplorer(context, {
    engineOf: (doc) => chosenEngine(context.workspaceState, doc),
    activeFile: () => manager.activeFile(),
  });
  const manager = new PreviewManager(context.workspaceState, workerPath, explorer.previewTimedOut);
  vscode.workspace.textDocuments.forEach((doc) => manager.refreshDiagnostics(doc));

  context.subscriptions.push(
    manager,
    explorer,
    vscode.commands.registerCommand('dot.showPreview', () => {
      const doc = vscode.window.activeTextEditor?.document;
      if (doc?.languageId === 'dot') manager.showPreview(doc);
    }),
    vscode.commands.registerCommand('dot.selectEngine', () => void selectEngine(manager, explorer)),
    vscode.commands.registerCommand('dot.clearEngineOverride', (uri?: vscode.Uri) =>
      void clearEngine(manager, explorer, uri),
    ),
    vscode.languages.registerCodeActionsProvider('dot', manager, {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix],
    }),
    vscode.workspace.onDidOpenTextDocument((doc) => manager.refreshDiagnostics(doc)),
    vscode.workspace.onDidCloseTextDocument((doc) => manager.closed(doc)),
    vscode.workspace.onDidChangeTextDocument((e) => manager.onDidChange(e)),
  );
  registerLanguageFeatures(context);

  // Pass the config readers as resolvers (not their current values): VS Code
  // builds the Markdown preview's markdown-it instance once, so the fence rule
  // must read `dot.preview.defaultEngine` / `dot.preview.useCurrentColor` per
  // render to observe a settings change (on the next preview render, no reload).
  return {
    extendMarkdownIt: (md) =>
      extendMarkdownIt(md, configuredDefaultEngine, configuredUseCurrentColor),
    ...(context.extensionMode === vscode.ExtensionMode.Test && { explorer }),
  };
}

export function deactivate(): void {
  // Everything is disposed via context.subscriptions (incl. the PreviewManager).
}
