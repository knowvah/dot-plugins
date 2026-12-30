// SPDX-License-Identifier: MIT
/**
 * Registers the DOT language features: thin providers over `@knowvah/dot-language`, which holds the rules
 * that the JetBrains plugin follows too.
 */
import * as vscode from 'vscode';
import { DotColorProvider } from './colors.js';
import { COMPLETION_TRIGGERS, DotCompletionProvider } from './completion.js';
import { DOT_LANGUAGE, DocumentModels, Guard } from './documents.js';
import { DotFoldingProvider } from './folding.js';
import { DotHoverProvider } from './hover.js';
import { DotNavigationProvider } from './navigation.js';
import { DotSymbolProvider } from './symbols.js';
import { LanguageValidator, VALIDATION_SETTINGS } from './validation.js';

const LOG_NAME = 'DOT Language';

export function registerLanguageFeatures(context: vscode.ExtensionContext): void {
  const { languages } = vscode;
  const log = vscode.window.createOutputChannel(LOG_NAME, { log: true });
  const models = new DocumentModels();
  const guard = new Guard(log);
  const validator = new LanguageValidator(models, guard);
  const navigation = new DotNavigationProvider(models, guard);
  validator.validateAll();

  context.subscriptions.push(
    log,
    validator,
    languages.registerCodeActionsProvider(DOT_LANGUAGE, validator, {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix],
    }),
    languages.registerCompletionItemProvider(DOT_LANGUAGE, new DotCompletionProvider(guard), ...COMPLETION_TRIGGERS),
    languages.registerHoverProvider(DOT_LANGUAGE, new DotHoverProvider(models, guard)),
    languages.registerDocumentSymbolProvider(DOT_LANGUAGE, new DotSymbolProvider(models, guard)),
    languages.registerFoldingRangeProvider(DOT_LANGUAGE, new DotFoldingProvider(models, guard)),
    languages.registerDefinitionProvider(DOT_LANGUAGE, navigation),
    languages.registerReferenceProvider(DOT_LANGUAGE, navigation),
    languages.registerDocumentHighlightProvider(DOT_LANGUAGE, navigation),
    languages.registerRenameProvider(DOT_LANGUAGE, navigation),
    languages.registerColorProvider(DOT_LANGUAGE, new DotColorProvider(models, guard)),
    vscode.workspace.onDidOpenTextDocument((document) => validator.validate(document)),
    vscode.workspace.onDidChangeTextDocument(({ document }) => validator.changed(document)),
    vscode.workspace.onDidCloseTextDocument((document) => validator.closed(document)),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(VALIDATION_SETTINGS)) validator.validateAll();
    }),
  );
}
