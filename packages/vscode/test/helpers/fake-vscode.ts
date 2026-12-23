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

class Range {
  constructor(readonly line: number, readonly start: number, readonly endLine: number, readonly end: number) {}
}
class Diagnostic {
  source?: string;
  code?: string;
  constructor(readonly range: Range, readonly message: string, readonly severity: number) {}
}
class CodeAction {
  command?: { command: string; arguments: unknown[] };
  isPreferred?: boolean;
  constructor(readonly title: string, readonly kind: string) {}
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
}

const createEvents = () => ({
  opened: new EventEmitter<FakeDocument>(),
  closed: new EventEmitter<FakeDocument>(),
  changed: new EventEmitter<{ document: FakeDocument; contentChanges: unknown[] }>(),
  activated: new EventEmitter<{ document: FakeDocument } | undefined>(),
});

/** What the user sees and does. */
class Editor {
  documents: FakeDocument[] = [];
  active: FakeDocument | undefined;
  /** The file in the active tab, when VS Code will not share its document. */
  activeTabFile: Uri | undefined;
  settings: Record<string, unknown> = {};
  panels: FakePanel[] = [];
  diagnostics = new Map<string, Diagnostic[]>();
  codeActions: { provideCodeActions(...args: unknown[]): CodeAction[] } | undefined;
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
  Disposable, EventEmitter, Uri, Range, Diagnostic, CodeAction, TabInputText,
  ExtensionMode: EXTENSION_MODE,
  ViewColumn: { Active: -1, Beside: -2 },
  DiagnosticSeverity: { Error: 0, Warning: 1 },
  CodeActionKind: { QuickFix: 'quickfix' },
  commands: {
    registerCommand(name: string, run: (...args: unknown[]) => unknown) {
      const { commands } = editor;
      commands.set(name, run);
      return new Disposable(() => commands.delete(name));
    },
  },
  languages: {
    createDiagnosticCollection() {
      const { diagnostics } = editor;
      return {
        set: (uri: Uri, items: Diagnostic[]) => diagnostics.set(uri.toString(), items),
        delete: (uri: Uri) => diagnostics.delete(uri.toString()),
        dispose: () => diagnostics.clear(),
      };
    },
    registerCodeActionsProvider(_: string, provider: NonNullable<Editor['codeActions']>) {
      editor.codeActions = provider;
      return new Disposable(() => {});
    },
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
    createOutputChannel: () => ({ info() {}, error() {}, dispose() {} }),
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
  },
};
