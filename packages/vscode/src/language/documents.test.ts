import * as language from '@knowvah/dot-language';
import type * as vscode from 'vscode';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeDocument } from '../../test/helpers/fake-vscode.js';
import { DocumentModels, DOT_LANGUAGE, Guard } from './documents.js';
import { isWithinLimit, MAX_LANGUAGE_BYTES } from './limits.js';

vi.mock('@knowvah/dot-language', { spy: true });

/** A document as the models read it. */
const open = (path: string, text: string) => new FakeDocument(path, text) as FakeDocument & vscode.TextDocument;

afterEach(() => {
  vi.clearAllMocks();
});

describe('isWithinLimit', () => {
  it('allows 2,500,000 bytes and no more', () => {
    expect(MAX_LANGUAGE_BYTES).toBe(2_500_000);
    expect(isWithinLimit('')).toBe(true);
    expect(isWithinLimit('a'.repeat(MAX_LANGUAGE_BYTES))).toBe(true);
    expect(isWithinLimit('a'.repeat(MAX_LANGUAGE_BYTES + 1))).toBe(false);
  });

  it('counts bytes, not characters', () => {
    const twoBytes = 'é';
    expect(isWithinLimit(twoBytes.repeat(MAX_LANGUAGE_BYTES / 2))).toBe(true);
    expect(isWithinLimit(twoBytes.repeat(MAX_LANGUAGE_BYTES / 2) + 'a')).toBe(false);
    expect(isWithinLimit('a'.repeat(1_000_000))).toBe(true);
  });
});

describe('DocumentModels', () => {
  it('reads a document once per version', () => {
    const models = new DocumentModels();
    const document = open('/graphs/a.gv', 'digraph { a }');
    const first = models.of(document);
    expect(first?.nodes.map(({ name }) => name)).toEqual(['a']);
    expect(models.of(document)).toBe(first);
    expect(language.buildModel).toHaveBeenCalledTimes(1);

    document.setText('digraph { b }');
    expect(models.of(document)?.nodes.map(({ name }) => name)).toEqual(['b']);
    expect(language.buildModel).toHaveBeenCalledTimes(2);
  });

  it('keeps the documents apart, also two of one path and one version', () => {
    const models = new DocumentModels();
    const one = open('/graphs/a.gv', 'digraph { a }');
    const reopened = open('/graphs/a.gv', 'graph { b }');
    expect([models.of(one)?.kind, models.of(reopened)?.kind]).toEqual(['digraph', 'graph']);
    models.of(one);
    models.of(reopened);
    expect(language.buildModel).toHaveBeenCalledTimes(2);
  });

  it('has no model for a document over the limit, and does not parse it', () => {
    const models = new DocumentModels();
    const document = open('/graphs/big.gv', `digraph { a }${' '.repeat(MAX_LANGUAGE_BYTES)}`);
    expect(models.of(document)).toBeNull();
    expect(models.of(document)).toBeNull();
    expect(language.buildModel).not.toHaveBeenCalled();
  });

  it('knows the language id of the manifest', () => {
    expect(DOT_LANGUAGE).toBe('dot');
  });
});

describe('Guard', () => {
  it('returns what the work returns', () => {
    const log = { error: vi.fn() };
    expect(new Guard(log).run('hover', 0, () => 42)).toBe(42);
    expect(log.error).not.toHaveBeenCalled();
  });

  it('returns the fallback when the work throws, and logs the first error of each feature', () => {
    const log = { error: vi.fn() };
    const guard = new Guard(log);
    const failure = new Error('broken');
    const fail = () => {
      throw failure;
    };
    expect(guard.run('hover', 'nothing', fail)).toBe('nothing');
    expect(guard.run('hover', 'nothing', fail)).toBe('nothing');
    expect(guard.run('completion', 'nothing', fail)).toBe('nothing');
    expect(log.error.mock.calls).toEqual([
      ['DOT hover failed; it shows nothing until the next change.', failure],
      ['DOT completion failed; it shows nothing until the next change.', failure],
    ]);
  });
});
