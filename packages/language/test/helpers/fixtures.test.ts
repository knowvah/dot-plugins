import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CARET, cases, FIXTURES_ROOT } from './fixtures.js';

const KIND = 'completion';

describe('cases', () => {
  let root: string;

  /** Write one fixture file of `KIND` under the temporary root. */
  function put(file: string, content: string): void {
    writeFileSync(join(root, KIND, file), content);
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'dot-language-fixtures-'));
    mkdirSync(join(root, KIND));
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it('removes the caret marker and reports where it was', () => {
    put('a.gv', `digraph { a [sh${CARET}] }`);
    put('a.json', '{ "labels": ["shape"] }');

    expect(cases(KIND, root)).toEqual([
      { name: 'a', text: 'digraph { a [sh] }', caret: 15, expected: { labels: ['shape'] }, after: null },
    ]);
  });

  it('gives a null caret to a case without a marker', () => {
    put('plain.gv', 'graph {}');
    put('plain.json', '[]');

    expect(cases(KIND, root)).toEqual([
      { name: 'plain', text: 'graph {}', caret: null, expected: [], after: null },
    ]);
  });

  it('returns the cases in the order of their names', () => {
    for (const name of ['b', 'c', 'a']) {
      put(`${name}.gv`, 'graph {}');
      put(`${name}.json`, 'null');
    }

    expect(cases(KIND, root).map((c) => c.name)).toEqual(['a', 'b', 'c']);
  });

  it('reads <case>.after.gv as the text after a rename, not as a case', () => {
    put('r.gv', `graph { ${CARET}a }`);
    put('r.json', '{ "name": "a", "occurrences": [[8, 9]], "renameTo": "b" }');
    put('r.after.gv', 'graph { b }');

    const found = cases(KIND, root);

    expect(found.map((c) => c.name)).toEqual(['r']);
    expect(found[0]?.after).toBe('graph { b }');
  });

  it('refuses a case with two markers', () => {
    put('two.gv', `graph { ${CARET}a ${CARET}b }`);
    put('two.json', 'null');

    expect(() => cases(KIND, root)).toThrow(`Fixture ${KIND}/two.gv has more than one ${CARET}`);
  });

  it('refuses a case without its JSON file', () => {
    put('lonely.gv', 'graph {}');

    expect(() => cases(KIND, root)).toThrow(`Fixture ${KIND}/lonely.gv has no lonely.json beside it`);
  });

  it('refuses a kind that has no folder', () => {
    expect(() => cases('no-such-kind', root)).toThrow('No fixture folder for kind "no-such-kind"');
  });

  it('reads the shared fixtures folder of the package by default', () => {
    expect(FIXTURES_ROOT.replaceAll('\\', '/')).toMatch(/packages\/language\/fixtures$/);
  });
});
