// SPDX-License-Identifier: MIT
/**
 * The checks of `@knowvah/dot-language` as VS Code diagnostics, with their quick fixes. They live in a
 * collection of their own, `dot-language`; the preview's collection `dot` is not touched.
 */
import { diagnose, type DiagnoseOptions, type Diagnostic, type Level } from '@knowvah/dot-language';
import * as vscode from 'vscode';
import { DOT_LANGUAGE, type DocumentModels, type Guard } from './documents.js';

/** The name of the collection and the `source` of every diagnostic in it. */
export const DIAGNOSTIC_SOURCE = 'dot-language';
/** How long after the last edit a document is checked. */
export const VALIDATION_DELAY_MS = 200;
/** The settings that turn the checks on and off; a change to one checks the open documents again. */
export const VALIDATION_SETTINGS = 'dot.validate';
const SETTINGS_SECTION = 'dot';
const ENABLED_SETTING = 'validate.enabled';
const UNKNOWN_ATTRIBUTES_SETTING = 'validate.unknownAttributes';
const CHECKS = 'validation';
const QUICK_FIXES = 'quick fixes';

/** A member of `vscode.DiagnosticSeverity`. */
export type SeverityName = 'Error' | 'Warning' | 'Information';

/** A hint is shown as information: VS Code's own hint level draws nothing under the text. */
const SEVERITIES: Readonly<Record<Level, SeverityName>> = {
  error: 'Error',
  warning: 'Warning',
  hint: 'Information',
};

export interface PlainPosition {
  readonly line: number;
  readonly character: number;
}

/** A diagnostic as plain data, ready to be made into a `vscode.Diagnostic`. */
export interface PlainDiagnostic {
  readonly start: PlainPosition;
  readonly end: PlainPosition;
  readonly message: string;
  readonly severity: SeverityName;
  readonly code: string;
}

export function toVsDiagnostics(
  diagnostics: readonly Diagnostic[],
  positionAt: (offset: number) => PlainPosition,
): PlainDiagnostic[] {
  return diagnostics.map(({ start, end, message, level, code }) => ({
    start: positionAt(start),
    end: positionAt(end),
    message,
    severity: SEVERITIES[level],
    code,
  }));
}

/** A diagnostic VS Code asks fixes for, by its code and its offsets in the text. */
export interface AskedDiagnostic {
  readonly code: string;
  readonly start: number;
  readonly end: number;
}

/** A quick fix as plain data: replace `start` to `end` with `text`. `asked` is the index of its diagnostic. */
export interface PlainCodeAction {
  readonly title: string;
  readonly start: number;
  readonly end: number;
  readonly text: string;
  readonly asked: number;
}

/** The fixes for `asked`: each one's diagnostic is found again in `found` by its code and its range. */
export function toCodeActions(found: readonly Diagnostic[], asked: readonly AskedDiagnostic[]): PlainCodeAction[] {
  return asked.flatMap(({ code, start, end }, index) => {
    const same = found.find((item) => item.code === code && item.start === start && item.end === end);
    return same?.fix === undefined ? [] : [{ ...same.fix, asked: index }];
  });
}

function setting(name: string): boolean {
  return vscode.workspace.getConfiguration(SETTINGS_SECTION).get<boolean>(name, true);
}

const options = (): DiagnoseOptions => ({ unknownAttributes: setting(UNKNOWN_ATTRIBUTES_SETTING) });

const toPosition = ({ line, character }: PlainPosition): vscode.Position => new vscode.Position(line, character);

function rangeOf(document: vscode.TextDocument, start: number, end: number): vscode.Range {
  return new vscode.Range(document.positionAt(start), document.positionAt(end));
}

/** Checks documents when they open and 200 ms after an edit, and offers the fixes of what it found. */
export class LanguageValidator implements vscode.CodeActionProvider, vscode.Disposable {
  private readonly collection = vscode.languages.createDiagnosticCollection(DIAGNOSTIC_SOURCE);
  private readonly pending = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly models: DocumentModels,
    private readonly guard: Guard,
  ) {}

  dispose(): void {
    for (const timer of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
    this.collection.dispose();
  }

  /** Checks `document` now. A document of another language is left alone. */
  validate(document: vscode.TextDocument): void {
    if (document.languageId !== DOT_LANGUAGE) return;
    this.cancel(document);
    this.collection.set(document.uri, this.guard.run(CHECKS, [], () => this.diagnosticsOf(document)));
  }

  /** Checks `document` once it has been still for `VALIDATION_DELAY_MS`. */
  changed(document: vscode.TextDocument): void {
    if (document.languageId !== DOT_LANGUAGE) return;
    this.cancel(document);
    const timer = setTimeout(() => this.validate(document), VALIDATION_DELAY_MS);
    this.pending.set(document.uri.toString(), timer);
  }

  closed(document: vscode.TextDocument): void {
    this.cancel(document);
    this.collection.delete(document.uri);
  }

  /** Checks every open document again, after a setting changed. */
  validateAll(): void {
    vscode.workspace.textDocuments.forEach((document) => this.validate(document));
  }

  private cancel(document: vscode.TextDocument): void {
    const key = document.uri.toString();
    clearTimeout(this.pending.get(key));
    this.pending.delete(key);
  }

  private found(document: vscode.TextDocument): Diagnostic[] {
    const model = setting(ENABLED_SETTING) ? this.models.of(document) : null;
    return model === null ? [] : diagnose(model, options());
  }

  private diagnosticsOf(document: vscode.TextDocument): vscode.Diagnostic[] {
    const plain = toVsDiagnostics(this.found(document), (offset) => document.positionAt(offset));
    return plain.map(({ start, end, message, severity, code }) => {
      const range = new vscode.Range(toPosition(start), toPosition(end));
      const diagnostic = new vscode.Diagnostic(range, message, vscode.DiagnosticSeverity[severity]);
      diagnostic.source = DIAGNOSTIC_SOURCE;
      diagnostic.code = code;
      return diagnostic;
    });
  }

  provideCodeActions(
    document: vscode.TextDocument,
    _range: vscode.Range,
    context: vscode.CodeActionContext,
  ): vscode.CodeAction[] {
    const asked = context.diagnostics.filter(({ source }) => source === DIAGNOSTIC_SOURCE);
    if (asked.length === 0) return [];
    return this.guard.run(QUICK_FIXES, [], () => this.fixes(document, asked));
  }

  private fixes(document: vscode.TextDocument, asked: readonly vscode.Diagnostic[]): vscode.CodeAction[] {
    const plainAsked = asked.map(({ code, range }) => ({
      code: String(code),
      start: document.offsetAt(range.start),
      end: document.offsetAt(range.end),
    }));
    return toCodeActions(this.found(document), plainAsked).map((fix) => {
      const action = new vscode.CodeAction(fix.title, vscode.CodeActionKind.QuickFix);
      action.edit = new vscode.WorkspaceEdit();
      action.edit.replace(document.uri, rangeOf(document, fix.start, fix.end), fix.text);
      action.diagnostics = [asked[fix.asked] as vscode.Diagnostic];
      action.isPreferred = true;
      return action;
    });
  }
}
