// SPDX-License-Identifier: MIT
/**
 * The part of VS Code this extension uses, kept in memory. Tests act on `editor` and read what the
 * extension did. `test/vscode/` runs the extension in the real one.
 *
 * Use it with: vi.mock('vscode', async () => (await import('../test/helpers/fake-vscode.js')).vscode)
 */
import { posix } from 'node:path';

type Listener = (value: never) => unknown;

class Disposable {
  constructor(readonly dispose: () => void) {}
  static from(...items: { dispose(): unknown }[]) {
    return new Disposable(() => items.forEach((item) => item.dispose()));
  }
}

class EventEmitter<T> {
  private readonly listeners = new Set<Listener>();
  readonly event = (listener: (value: T) => unknown) => {
    this.listeners.add(listener as Listener);
    return new Disposable(() => this.listeners.delete(listener as Listener));
  };
  fire(value: T) {
    this.listeners.forEach((listener) => listener(value as never));
  }
  dispose() {
    this.listeners.clear();
  }
}

export class Uri {
  private constructor(readonly path: string) {}
  static file = (path: string) => new Uri(path);
  static parse = (text: string) => new Uri(text.replace('file://', ''));
  static joinPath = (base: Uri, ...parts: string[]) => new Uri(posix.join(base.path, ...parts));
  get fsPath() {
    return this.path;
  }
  toString() {
    return `file://${this.path}`;
  }
}

export class Position {
  constructor(readonly line: number, readonly character: number) {}
}
/**
 * Made from two positions, or from four numbers as the real one also allows. The four-number form keeps the
 * fields the preview's tests read (`line`, `start`, `endLine`, `end` as numbers); the language features always
 * pass positions, and then `start` and `end` are positions.
 */
export class Range {
  readonly line?: number;
  readonly endLine?: number;
  readonly start: Position | number;
  readonly end: Position | number;
  constructor(start: Position | number, end: Position | number, endLine?: number, endCharacter?: number) {
    if (typeof start === 'number') {
      [this.line, this.start, this.endLine, this.end] = [start, end, endLine, endCharacter as number];
    } else {
      [this.start, this.end] = [start, end];
    }
  }
}
export class Diagnostic {
  source?: string;
  code?: string;
  constructor(readonly range: Range, readonly message: string, readonly severity: number) {}
}
/** Records the replacements asked of it, in order. */
export class WorkspaceEdit {
  readonly replacements: { uri: Uri; range: Range; text: string }[] = [];
  replace(uri: Uri, range: Range, text: string) {
    this.replacements.push({ uri, range, text });
  }
}
export class CodeAction {
  command?: { command: string; arguments: unknown[] };
  isPreferred?: boolean;
  edit?: WorkspaceEdit;
  diagnostics?: Diagnostic[];
  constructor(readonly title: string, readonly kind: string) {}
}
export class CompletionItem {
  detail?: string;
  constructor(readonly label: string, readonly kind: number) {}
}
export class MarkdownString {
  constructor(readonly value: string) {}
}
export class Hover {
  constructor(readonly contents: MarkdownString, readonly range: Range) {}
}
/** Like the real one, it refuses an empty name. */
export class DocumentSymbol {
  children: DocumentSymbol[] = [];
  constructor(
    readonly name: string,
    readonly detail: string,
    readonly kind: number,
    readonly range: Range,
    readonly selectionRange: Range,
  ) {
    if (name === '') throw new Error('name must not be falsy');
  }
}
export class FoldingRange {
  constructor(readonly start: number, readonly end: number) {}
}
export class Location {
  constructor(readonly uri: Uri, readonly range: Range) {}
}
export class DocumentHighlight {
  constructor(readonly range: Range) {}
}
export class Color {
  constructor(readonly red: number, readonly green: number, readonly blue: number, readonly alpha: number) {}
}
export class ColorInformation {
  constructor(readonly range: Range, readonly color: Color) {}
}
export class TextEdit {
  constructor(readonly range: Range, readonly newText: string) {}
}
export class ColorPresentation {
  textEdit?: TextEdit;
  constructor(readonly label: string) {}
}
class TabInputText {
  constructor(readonly uri: Uri) {}
}

/** Like the real one, it throws if used after closing. */
export class FakePanel {
  reveals = 0;
  /** Whether it has the focus. */
  active = false;
  /** Everything sent to its page. */
  posted: unknown[] = [];
  isDisposed = false;
  private currentTitle: string;
  private page = '';
  private readonly closed = new EventEmitter<void>();
  readonly received = new EventEmitter<unknown>();
  constructor(readonly viewType: string, title: string, readonly options: Record<string, unknown>) {
    this.currentTitle = title;
  }
  private check() {
    if (this.isDisposed) throw new Error('Webview is disposed');
  }
  get title() {
    return this.currentTitle;
  }
  set title(value: string) {
    this.check();
    this.currentTitle = value;
  }
  /** What the panel shows, or showed when it closed. */
  get html() {
    return this.page;
  }
  get webview() {
    this.check();
    const panel = this;
    return {
      cspSource: 'https://webview.test',
      asWebviewUri: (uri: Uri) => `https://webview.test${uri.path}`,
      onDidReceiveMessage: this.received.event,
      postMessage: async (message: unknown) => panel.posted.push(message) > 0,
      get html() {
        return panel.page;
      },
      set html(value: string) {
        panel.page = value;
      },
    };
  }
  onDidDispose = this.closed.event;
  reveal() {
    this.check();
    this.reveals++;
  }
  dispose() {
    this.isDisposed = true;
    this.closed.fire();
  }
}

export class FakeDocument {
  version = 1;
  readonly uri: Uri;
  constructor(path: string, private text: string, readonly languageId = 'dot') {
    this.uri = Uri.file(path);
  }
  getText() {
    return this.text;
  }
  setText(text: string) {
    this.text = text;
    this.version++;
  }
  lineAt(line: number) {
    return { text: this.text.split('\n')[line] as string };
  }
  /** Lines end at `\n`, which is enough for the texts of the tests. */
  positionAt(offset: number): Position {
    const before = this.text.slice(0, offset).split('\n');
    return new Position(before.length - 1, (before[before.length - 1] as string).length);
  }
  offsetAt({ line, character }: Position): number {
    const lines = this.text.split('\n').slice(0, line);
    return lines.reduce((offset, text) => offset + text.length + 1, 0) + character;
  }
}

type CodeActionSource = { provideCodeActions(...args: unknown[]): CodeAction[] };

const createEvents = () => ({
  opened: new EventEmitter<FakeDocument>(),
  closed: new EventEmitter<FakeDocument>(),
  changed: new EventEmitter<{ document: FakeDocument; contentChanges: unknown[] }>(),
  activated: new EventEmitter<{ document: FakeDocument } | undefined>(),
  configured: new EventEmitter<{ affectsConfiguration(section: string): boolean }>(),
});

/** What the user sees and does. */
class Editor {
  documents: FakeDocument[] = [];
  active: FakeDocument | undefined;
  /** The file in the active tab, when VS Code will not share its document. */
  activeTabFile: Uri | undefined;
  settings: Record<string, unknown> = {};
  panels: FakePanel[] = [];
  /** The diagnostics of each collection, by the collection's name and then by the document's URI. */
  readonly collections = new Map<string, Map<string, Diagnostic[]>>();
  readonly codeActionProviders: CodeActionSource[] = [];
  /** The language providers by what they provide (`completion`, `hover`, ...), with what they were registered with. */
  readonly providers = new Map<string, { provider: unknown; options: unknown[] }>();
  /** The display language, as `vscode.env.language` gives it. */
  language = 'en';
  /** What the extension wrote to its logs as errors: the message and what came with it. */
  logged: unknown[][] = [];
  notices: string[] = [];
  /** The button pressed on the next notices. */
  answer: string | undefined;
  /** Files that cannot be opened, with their size, or undefined if they do not exist. */
  unreadable = new Map<string, number | undefined>();
  /** Picks from a list. Undefined closes the list. */
  pick: (labels: string[]) => string | undefined = () => undefined;
  readonly commands = new Map<string, (...args: unknown[]) => unknown>();
  readonly state = new Map<string, unknown>();
  /** Like `state`, but for every workspace. */
  readonly globalState = new Map<string, unknown>();
  readonly events = createEvents();

  collection(name: string): Map<string, Diagnostic[]> {
    if (!this.collections.has(name)) this.collections.set(name, new Map());
    return this.collections.get(name) as Map<string, Diagnostic[]>;
  }
  /** The preview's collection, `dot`. */
  get diagnostics() {
    return this.collection('dot');
  }
  /** Every registered provider of code actions, asked as one. */
  get codeActions(): CodeActionSource | undefined {
    const providers = this.codeActionProviders;
    if (providers.length === 0) return undefined;
    return { provideCodeActions: (...args) => providers.flatMap((provider) => provider.provideCodeActions(...args)) };
  }
  /** The provider registered for `feature`, typed by the caller. Throws when there is none. */
  provider<T>(feature: string): T {
    const registered = this.providers.get(feature);
    if (registered === undefined) throw new Error(`No ${feature} provider is registered`);
    return registered.provider as T;
  }
  /** Changes settings and tells the extension, as the settings editor does. */
  configure(settings: Record<string, unknown>) {
    Object.assign(this.settings, settings);
    const changed = Object.keys(settings);
    this.events.configured.fire({
      affectsConfiguration: (section: string) => changed.some((key) => key === section || key.startsWith(`${section}.`)),
    });
  }

  open(path: string, text: string, languageId?: string): FakeDocument {
    const document = new FakeDocument(path, text, languageId);
    this.documents.push(document);
    this.events.opened.fire(document);
    this.focus(document);
    return document;
  }
  focus(document: FakeDocument | undefined) {
    this.active = document;
    this.events.activated.fire(document && { document });
  }
  type(document: FakeDocument, text: string) {
    document.setText(text);
    this.events.changed.fire({ document, contentChanges: [{}] });
  }
  close(document: FakeDocument) {
    this.documents = this.documents.filter((open) => open !== document);
    this.events.closed.fire(document);
  }
  run(command: string, ...args: unknown[]) {
    return this.commands.get(command)!(...args);
  }
}

/** Replaced before each test by `resetEditor`. */
export let editor = new Editor();
export function resetEditor(): Editor {
  editor = new Editor();
  return editor;
}

const notify = async (text: string) => {
  editor.notices.push(text);
  return editor.answer;
};
const EXTENSION_MODE = { Production: 1, Development: 2, Test: 3 };

/** A `vscode.languages.register...Provider` function that files the provider under `feature`. */
const registerAs = (feature: string) => (_: string, provider: unknown, ...options: unknown[]) => {
  const { providers } = editor;
  providers.set(feature, { provider, options });
  return new Disposable(() => providers.delete(feature));
};

const memento = (state: Map<string, unknown>) => ({
  get: (key: string) => state.get(key),
  update: async (key: string, value: unknown) => void (value === undefined ? state.delete(key) : state.set(key, value)),
});

export function fakeContext(mode: keyof typeof EXTENSION_MODE = 'Production') {
  return {
    extensionUri: Uri.file('/extension'),
    extensionMode: EXTENSION_MODE[mode],
    subscriptions: [] as { dispose(): unknown }[],
    workspaceState: memento(editor.state),
    globalState: memento(editor.globalState),
  };
}

export const vscode = {
  Disposable, EventEmitter, Uri, Position, Range, Diagnostic, CodeAction, WorkspaceEdit, TabInputText,
  CompletionItem, MarkdownString, Hover, DocumentSymbol, FoldingRange, Location, DocumentHighlight,
  Color, ColorInformation, ColorPresentation, TextEdit,
  SymbolKind: { Module: 1, Namespace: 2, Variable: 12 },
  CompletionItemKind: { Variable: 5, Property: 9, Keyword: 13, Color: 15, EnumMember: 19, Constant: 20 },
  env: {
    get language() {
      return editor.language;
    },
  },
  ExtensionMode: EXTENSION_MODE,
  ViewColumn: { Active: -1, Beside: -2 },
  DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
  CodeActionKind: { QuickFix: 'quickfix' },
  commands: {
    registerCommand(name: string, run: (...args: unknown[]) => unknown) {
      const { commands } = editor;
      commands.set(name, run);
      return new Disposable(() => commands.delete(name));
    },
  },
  languages: {
    createDiagnosticCollection(name: string) {
      const diagnostics = editor.collection(name);
      return {
        set: (uri: Uri, items: Diagnostic[]) => diagnostics.set(uri.toString(), items),
        delete: (uri: Uri) => diagnostics.delete(uri.toString()),
        dispose: () => diagnostics.clear(),
      };
    },
    registerCodeActionsProvider(_: string, provider: CodeActionSource) {
      const { codeActionProviders } = editor;
      codeActionProviders.push(provider);
      return new Disposable(() => void codeActionProviders.splice(codeActionProviders.indexOf(provider), 1));
    },
    registerCompletionItemProvider: registerAs('completion'),
    registerHoverProvider: registerAs('hover'),
    registerDocumentSymbolProvider: registerAs('symbols'),
    registerFoldingRangeProvider: registerAs('folding'),
    registerDefinitionProvider: registerAs('definition'),
    registerReferenceProvider: registerAs('references'),
    registerDocumentHighlightProvider: registerAs('highlights'),
    registerRenameProvider: registerAs('rename'),
    registerColorProvider: registerAs('colors'),
  },
  window: {
    get activeTextEditor() {
      return editor.active && { document: editor.active };
    },
    get tabGroups() {
      const input = editor.activeTabFile && new TabInputText(editor.activeTabFile);
      return { activeTabGroup: { activeTab: input && { input } } };
    },
    onDidChangeActiveTextEditor: (listener: () => void) => editor.events.activated.event(listener),
    createWebviewPanel(viewType: string, title: string, _: unknown, options: Record<string, unknown>) {
      const panel = new FakePanel(viewType, title, options);
      editor.panels.push(panel);
      return panel;
    },
    createOutputChannel: () => ({ info() {}, error: (...args: unknown[]) => void editor.logged.push(args), dispose() {} }),
    showInformationMessage: notify,
    showErrorMessage: notify,
    async showQuickPick<T extends { label: string }>(items: T[]) {
      const label = editor.pick(items.map((item) => item.label));
      return items.find((item) => item.label === label);
    },
  },
  workspace: {
    get textDocuments() {
      return editor.documents;
    },
    getConfiguration: (section: string) => ({
      get: (key: string, fallback: unknown) => editor.settings[`${section}.${key}`] ?? fallback,
    }),
    fs: {
      async stat(uri: Uri) {
        const size = editor.unreadable.get(uri.toString());
        if (size === undefined) throw new Error('File not found');
        return { size };
      },
    },
    async openTextDocument(uri: Uri) {
      if (editor.unreadable.has(uri.toString())) throw new Error('File not found');
      return editor.documents.find((document) => document.uri.toString() === uri.toString());
    },
    onDidOpenTextDocument: (listener: () => void) => editor.events.opened.event(listener),
    onDidCloseTextDocument: (listener: () => void) => editor.events.closed.event(listener),
    onDidChangeTextDocument: (listener: () => void) => editor.events.changed.event(listener),
    onDidChangeConfiguration: (listener: () => void) => editor.events.configured.event(listener),
  },
};
