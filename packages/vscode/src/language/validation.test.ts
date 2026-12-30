import * as language from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type CodeAction,
  type Diagnostic,
  type FakeDocument,
  fakeContext,
  type Position,
  resetEditor,
} from '../../test/helpers/fake-vscode.js';
import { activate } from '../extension.js';
import { MAX_LANGUAGE_BYTES } from './limits.js';
import { registerLanguageFeatures } from './register.js';
import { DIAGNOSTIC_SOURCE, toCodeActions, toVsDiagnostics, VALIDATION_DELAY_MS } from './validation.js';

vi.mock('vscode', async () => (await import('../../test/helpers/fake-vscode.js')).vscode);
vi.mock('@knowvah/dot-language', { spy: true });

const PATH = '/graphs/a.gv';
const WRONG_OPERATOR = 'digraph { a -- b }';
const SEVERITY = { Error: 0, Warning: 1, Information: 2 };

let editor: ReturnType<typeof resetEditor>;
let context: ReturnType<typeof fakeContext>;

const start = () => {
  context = fakeContext();
  registerLanguageFeatures(context as unknown as vscode.ExtensionContext);
};
const pause = () => vi.advanceTimersByTimeAsync(VALIDATION_DELAY_MS);
const found = (document: FakeDocument): Diagnostic[] =>
  editor.collection(DIAGNOSTIC_SOURCE).get(document.uri.toString()) ?? [];
const codes = (document: FakeDocument) => found(document).map(({ code }) => code);

/** A diagnostic as `[code, severity, startLine:startCharacter-endLine:endCharacter]`. */
function line({ code, severity, range }: Diagnostic): unknown[] {
  const [from, to] = [range.start as Position, range.end as Position];
  return [code, severity, `${from.line}:${from.character}-${to.line}:${to.character}`];
}

function fixesFor(document: FakeDocument, diagnostics: unknown[]): CodeAction[] {
  return editor.codeActions!.provideCodeActions(document, undefined, { diagnostics });
}

/** The text of `document` after the edits of `action`. */
function applied(document: FakeDocument, { edit }: CodeAction): string {
  const text = document.getText();
  const edits = edit!.replacements.map(({ range, text: written }) => ({
    start: document.offsetAt(range.start as Position),
    end: document.offsetAt(range.end as Position),
    written,
  }));
  return edits.reduceRight((result, { start, end, written }) => result.slice(0, start) + written + result.slice(end), text);
}

beforeEach(() => {
  vi.useFakeTimers();
  editor = resetEditor();
});
afterEach(() => {
  vi.useRealTimers();
  // Back to the package's own function after a test made it throw.
  vi.mocked(language.diagnose).mockReset();
});

describe('toVsDiagnostics', () => {
  const positionAt = (offset: number) => ({ line: Math.floor(offset / 10), character: offset % 10 });

  it('turns levels into severities: error, warning, and information for a hint', () => {
    const levels = ['error', 'warning', 'hint'] as const;
    const diagnostics = levels.map((level) => ({ code: 'syntax' as const, level, start: 0, end: 1, message: level }));
    expect(toVsDiagnostics(diagnostics, positionAt).map(({ severity }) => severity)).toEqual(['Error', 'Warning', 'Information']);
  });

  it('keeps the code and the message, and asks for the position of each end', () => {
    const diagnostic = { code: 'invalid-value' as const, level: 'warning' as const, start: 12, end: 31, message: 'No.' };
    expect(toVsDiagnostics([diagnostic], positionAt)).toEqual([
      { start: { line: 1, character: 2 }, end: { line: 3, character: 1 }, message: 'No.', severity: 'Warning', code: 'invalid-value' },
    ]);
    expect(toVsDiagnostics([], positionAt)).toEqual([]);
  });
});

describe('toCodeActions', () => {
  const fix = { title: 'Change to "->"', start: 12, end: 14, text: '->' };
  const withFix = { code: 'edge-operator' as const, level: 'error' as const, start: 12, end: 14, message: 'm', fix };
  const withoutFix = { code: 'invalid-value' as const, level: 'warning' as const, start: 20, end: 24, message: 'm' };

  it('gives the fix of each asked diagnostic that has one, with the index of that diagnostic', () => {
    const asked = [
      { code: 'invalid-value', start: 20, end: 24 },
      { code: 'edge-operator', start: 12, end: 14 },
    ];
    expect(toCodeActions([withFix, withoutFix], asked)).toEqual([{ ...fix, asked: 1 }]);
  });

  it('gives nothing for a diagnostic that is no longer found: another code, or another range', () => {
    expect(toCodeActions([withFix], [{ code: 'unknown-attribute', start: 12, end: 14 }])).toEqual([]);
    expect(toCodeActions([withFix], [{ code: 'edge-operator', start: 12, end: 15 }])).toEqual([]);
    expect(toCodeActions([withFix], [{ code: 'edge-operator', start: 11, end: 14 }])).toEqual([]);
    expect(toCodeActions([], [{ code: 'edge-operator', start: 12, end: 14 }])).toEqual([]);
  });
});

describe('checks', () => {
  it('shows a wrong edge operator 200 ms after the last edit, and leaves the collection "dot" alone', async () => {
    activate(fakeContext() as unknown as vscode.ExtensionContext);
    const document = editor.open(PATH, 'digraph { a -> b }');
    expect(found(document)).toEqual([]);
    const previewBefore = [...editor.diagnostics];

    editor.type(document, 'digraph { a - b }');
    editor.type(document, WRONG_OPERATOR);
    await vi.advanceTimersByTimeAsync(VALIDATION_DELAY_MS - 1);
    expect(found(document)).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);

    expect(found(document).map(line)).toEqual([['edge-operator', SEVERITY.Error, '0:12-0:14']]);
    expect(found(document)[0]).toMatchObject({
      source: 'dot-language',
      message: 'A digraph joins nodes with "->", not "--".',
    });
    expect([...editor.diagnostics]).toEqual(previewBefore);
    expect(editor.collections.get('dot')?.get(document.uri.toString()) ?? []).toEqual([]);
  });

  it('checks a document when it opens, and the documents that are open at the start', () => {
    const early = editor.open('/graphs/early.gv', WRONG_OPERATOR);
    start();
    const late = editor.open('/graphs/late.gv', 'graph { a -> b }');
    expect(codes(early)).toEqual(['edge-operator']);
    expect(codes(late)).toEqual(['edge-operator']);
  });

  it('shows each level with its severity, on the right lines', () => {
    start();
    const document = editor.open(PATH, 'digraph {\n  a -- b\n  rankdir=sideways\n  c [colour=red]\n  d ->\n}\n');
    expect(found(document).map(line)).toEqual([
      ['edge-operator', SEVERITY.Error, '1:4-1:6'],
      ['invalid-value', SEVERITY.Warning, '2:10-2:18'],
      ['unknown-attribute', SEVERITY.Information, '3:5-3:11'],
      ['syntax', SEVERITY.Error, '4:6-4:6'],
    ]);
  });

  it('checks again after each edit, once the typing stops', async () => {
    start();
    const document = editor.open(PATH, WRONG_OPERATOR);
    editor.type(document, 'digraph { a -> b }');
    expect(codes(document)).toEqual(['edge-operator']);
    await pause();
    expect(codes(document)).toEqual([]);
  });

  it('leaves a document of another language alone', async () => {
    start();
    const document = editor.open('/notes/a.md', WRONG_OPERATOR, 'markdown');
    editor.type(document, WRONG_OPERATOR);
    await pause();
    expect(editor.collection(DIAGNOSTIC_SOURCE).has(document.uri.toString())).toBe(false);
  });

  it('forgets a document that closes, also while a check is waiting', async () => {
    start();
    const document = editor.open(PATH, 'digraph { a -> b }');
    editor.type(document, WRONG_OPERATOR);
    editor.close(document);
    await pause();
    expect(editor.collection(DIAGNOSTIC_SOURCE).has(document.uri.toString())).toBe(false);
  });

  it('stops its waiting checks and empties its collection when the extension stops', async () => {
    start();
    const document = editor.open(PATH, WRONG_OPERATOR);
    editor.type(document, 'graph { a -> b }');
    context.subscriptions.forEach((item) => item.dispose());
    await pause();
    expect(editor.collection(DIAGNOSTIC_SOURCE).size).toBe(0);
    expect(editor.codeActions).toBeUndefined();
  });

  it('shows nothing for a document of more than the limit', () => {
    start();
    const padding = ' '.repeat(MAX_LANGUAGE_BYTES + 1 - WRONG_OPERATOR.length);
    const atLimit = editor.open('/graphs/at.gv', WRONG_OPERATOR + padding.slice(1));
    const over = editor.open('/graphs/over.gv', WRONG_OPERATOR + padding);
    expect(Buffer.byteLength(over.getText())).toBe(MAX_LANGUAGE_BYTES + 1);
    expect(codes(atLimit)).toEqual(['edge-operator']);
    expect(codes(over)).toEqual([]);
  });

  it('clears the document and logs the error once when the checks throw', async () => {
    start();
    const document = editor.open(PATH, WRONG_OPERATOR);
    expect(codes(document)).toEqual(['edge-operator']);
    const failure = new Error('broken');
    vi.mocked(language.diagnose).mockImplementation(() => {
      throw failure;
    });
    editor.type(document, 'graph { a -> b }');
    await pause();
    expect(found(document)).toEqual([]);
    editor.type(document, 'graph { a -> c }');
    await pause();
    expect(editor.logged).toEqual([['DOT validation failed; it shows nothing until the next change.', failure]]);
  });
});

describe('settings', () => {
  const TEXT = 'digraph { a -- b [colour=red] }';

  it('shows nothing when dot.validate.enabled is off, and checks again when it is turned on', () => {
    editor.settings['dot.validate.enabled'] = false;
    start();
    const document = editor.open(PATH, TEXT);
    expect(found(document)).toEqual([]);
    editor.configure({ 'dot.validate.enabled': true });
    expect(codes(document)).toEqual(['edge-operator', 'unknown-attribute']);
    editor.configure({ 'dot.validate.enabled': false });
    expect(found(document)).toEqual([]);
  });

  it('leaves out unknown attributes when dot.validate.unknownAttributes is off; the rest still reports', () => {
    start();
    const document = editor.open(PATH, TEXT);
    expect(codes(document)).toEqual(['edge-operator', 'unknown-attribute']);
    editor.configure({ 'dot.validate.unknownAttributes': false });
    expect(codes(document)).toEqual(['edge-operator']);
  });

  it('does not check again for a setting of something else', () => {
    start();
    const document = editor.open(PATH, TEXT);
    vi.mocked(language.diagnose).mockClear();
    editor.configure({ 'dot.preview.defaultEngine': 'neato' });
    expect(language.diagnose).not.toHaveBeenCalled();
    expect(codes(document)).toEqual(['edge-operator', 'unknown-attribute']);
  });
});

describe('quick fixes', () => {
  it('offers one fix for a wrong edge operator, which writes the right one', () => {
    start();
    const document = editor.open(PATH, WRONG_OPERATOR);
    const [diagnostic] = found(document);
    const fixes = fixesFor(document, [diagnostic]);
    expect(fixes.map(({ title, kind, isPreferred }) => [title, kind, isPreferred])).toEqual([['Change to "->"', 'quickfix', true]]);
    expect(fixes[0]?.diagnostics).toEqual([diagnostic]);
    expect(fixes[0]?.edit?.replacements.map(({ uri }) => uri)).toEqual([document.uri]);
    expect(applied(document, fixes[0] as CodeAction)).toBe('digraph { a -> b }');
  });

  it('offers the nearest attribute for an unknown one, and nothing where there is no fix', () => {
    start();
    const document = editor.open(PATH, 'digraph {\n  a [colour=red, shape=blob, mycustomkey=1]\n}');
    const [unknown, invalid, noFix] = found(document);
    expect(codes(document)).toEqual(['unknown-attribute', 'invalid-value', 'unknown-attribute']);
    const fixes = fixesFor(document, [unknown, invalid, noFix]);
    expect(fixes.map(({ title }) => title)).toEqual(['Change to "color"']);
    expect(applied(document, fixes[0] as CodeAction)).toBe('digraph {\n  a [color=red, shape=blob, mycustomkey=1]\n}');
  });

  it('offers nothing for the diagnostics of others, without looking at the text', () => {
    start();
    const document = editor.open(PATH, WRONG_OPERATOR);
    vi.mocked(language.diagnose).mockClear();
    expect(fixesFor(document, [{ code: 'edge-operator', source: 'dot' }, { code: 'something-else' }])).toEqual([]);
    expect(fixesFor(document, [])).toEqual([]);
    expect(language.diagnose).not.toHaveBeenCalled();
  });

  it('offers nothing for a diagnostic that the text no longer has, or when the checks are off', () => {
    start();
    const document = editor.open(PATH, WRONG_OPERATOR);
    const [stale] = found(document);
    document.setText('digraph {  a -- b }');
    expect(fixesFor(document, [stale])).toEqual([]);
    document.setText(WRONG_OPERATOR);
    editor.settings['dot.validate.enabled'] = false;
    expect(fixesFor(document, [stale])).toEqual([]);
  });

  it('offers nothing and logs once when finding the fixes throws', () => {
    start();
    const document = editor.open(PATH, WRONG_OPERATOR);
    const [diagnostic] = found(document);
    vi.mocked(language.diagnose).mockImplementation(() => {
      throw new Error('broken');
    });
    expect(fixesFor(document, [diagnostic])).toEqual([]);
    expect(fixesFor(document, [diagnostic])).toEqual([]);
    expect(editor.logged.map(([message]) => message)).toEqual(['DOT quick fixes failed; it shows nothing until the next change.']);
  });
});
