import { describe, expect, it } from 'vitest';
import { CARET, cases } from '../test/helpers/fixtures.js';
import { buildModel } from './model.js';
import { occurrencesAt, RENAME_ERRORS, renameEdits, type TextEdit } from './nodes.js';

/** `source` without its `<caret>`, and where the marker was. */
function marked(source: string): { text: string; offset: number } {
  const offset = source.indexOf(CARET);
  expect(offset).toBeGreaterThanOrEqual(0);
  return { text: source.replace(CARET, ''), offset };
}

/** The node at the `<caret>` as `name: start-end, ...`, or null. */
function found(source: string): string | null {
  const { text, offset } = marked(source);
  const occurrences = occurrencesAt(buildModel(text), offset);
  if (occurrences === null) return null;
  const ranges = occurrences.ranges.map(({ start, end }) => `${start}-${end}`);
  return `${occurrences.name}: ${ranges.join(', ')}`;
}

function apply(text: string, edits: readonly TextEdit[]): string {
  const backwards = [...edits].sort((a, b) => b.start - a.start);
  return backwards.reduce((result, { start, end, text: written }) => result.slice(0, start) + written + result.slice(end), text);
}

/** The text after the node at the `<caret>` is renamed, or the error. */
function renamed(source: string, newName: string): string {
  const { text, offset } = marked(source);
  const result = renameEdits(buildModel(text), offset, newName);
  return result.error === undefined ? apply(text, result.edits) : `error: ${result.error}`;
}

/** `[source, the node and its ranges, or null]` */
const OCCURRENCE_CASES: [source: string, expected: string | null][] = [
  ['digraph { a<caret> -> b; a [shape=box] }', 'a: 10-11, 18-19'],
  ['digraph { <caret>a -> b }', 'a: 10-11'],
  ['digraph { alp<caret>ha -> b; alpha }', 'alpha: 10-15, 22-27'],
  ['digraph { a -> b; <caret>b -> a }', 'b: 15-16, 18-19'],
  ['digraph { a -> "a<caret>"; a [shape=box] }', 'a: 10-11, 15-18, 20-21'],
  ['digraph { "a" + "b" -> ab<caret> }', 'ab: 10-19, 23-25'],
  ['digraph { a<caret>:n -> b:s }', 'a: 10-11'],
  ['digraph { a:n -> a:p:s; a<caret> }', 'a: 10-11, 17-18, 24-25'],
  ['digraph { a -> b; subgraph cluster_x { a<caret> } { a } }', 'a: 10-11, 39-40, 45-46'],
  ['digraph { a -> { b<caret> c } -> b }', 'b: 17-18, 26-27'],
  ['digraph { A -> a<caret> }', 'a: 15-16'],
  ['digraph { 1<caret> -> 1.0 -> "1" }', '1: 10-11, 22-25'],
  ['digraph { "é😀"<caret> -> x; "é😀" }', 'é😀: 10-15, 22-27'],
  ['digraph { a [color=red\n b -> a<caret>', 'a: 10-11, 29-30'],
  ['digraph { a<caret> -> ; a -> }', 'a: 10-11, 17-18'],
  ['digraph { a:p<caret>ort -> b }', null],
  ['digraph { a:port:n<caret> -> b }', null],
  ['digraph { a:<caret>n }', null],
  ['digraph { no<caret>de [shape=box] }', null],
  ['di<caret>graph { a }', null],
  ['digraph { a [sha<caret>pe=box] }', null],
  ['digraph { a [label=a<caret>] }', null],
  ['digraph { rank<caret>dir=LR; rankdir }', null],
  ['digraph { subgraph a<caret> { a } }', null],
  ['digraph a<caret> { a }', null],
  ['digraph { a -<caret>> b }', null],
  ['digraph { a ;<caret> ; b }', null],
  ['digraph { a // a<caret>\n}', null],
  ['digraph { a } a<caret>', null],
  ['digraph { <a><caret> -> a }', null],
  ['digraph { <<b>a</b<caret>>> -> a }', null],
  ['digraph { <a> -> a<caret>; "<a>" }', 'a: 17-18'],
  ['digraph { <a> -> "<a><caret>" }', '<a>: 17-22'],
  ['<caret>', null],
];

describe('occurrencesAt', () => {
  it.each(OCCURRENCE_CASES)('at %j: %j', (source, expected) => {
    expect(found(source)).toBe(expected);
  });

  it('takes the name on the left when the cursor is between two names that touch', () => {
    expect(found('digraph { "a"<caret>"b" }')).toBe('a: 10-13');
  });

  it('answers null for an offset outside the text', () => {
    const model = buildModel('digraph { a }');
    expect(occurrencesAt(model, -1)).toBeNull();
    expect(occurrencesAt(model, 99)).toBeNull();
  });
});

/** `[source, the new name, the text after the rename or the error]` */
const RENAME_CASES: [source: string, newName: string, expected: string][] = [
  ['digraph { <caret>a -> "a"; a [shape=box] }', 'my node', 'digraph { "my node" -> "my node"; "my node" [shape=box] }'],
  ['digraph { a<caret> -> b; a }', 'start', 'digraph { start -> b; start }'],
  ['digraph { "a b"<caret> -> c }', 'ab', 'digraph { ab -> c }'],
  ['digraph { a<caret>:n -> b; b -> a:s }', 'x y', 'digraph { "x y":n -> b; b -> "x y":s }'],
  ['digraph { a<caret> }', 'node', 'digraph { "node" }'],
  ['digraph { a<caret> }', 'Graph', 'digraph { "Graph" }'],
  ['digraph { a<caret> }', '42', 'digraph { 42 }'],
  ['digraph { a<caret> }', '-.5', 'digraph { -.5 }'],
  ['digraph { a<caret> }', '4x', 'digraph { "4x" }'],
  ['digraph { a<caret> }', 'say "hi"', 'digraph { "say \\"hi\\"" }'],
  ['digraph { a<caret> }', '<b>', 'digraph { "<b>" }'],
  ['digraph { a<caret> }', 'é', 'digraph { é }'],
  ['digraph { a<caret> }', 'a\\b', 'digraph { "a\\b" }'],
  ['digraph { a<caret> -> b }', 'b', 'digraph { b -> b }'],
  ['digraph { "a" + "b"<caret> -> ab }', 'c', 'digraph { c -> c }'],
  ['digraph { a [label=a]; subgraph a { a<caret> } }', 'z', 'digraph { z [label=a]; subgraph a { z } }'],
  ['digraph { a<caret> }', '', 'error: empty-name'],
  ['digraph { a<caret> }', 'a\\', 'error: invalid-name'],
  ['digraph { a<caret> }', 'a\\"b', 'error: invalid-name'],
  ['digraph { a<caret> }', 'a\\\nb', 'error: invalid-name'],
  ['digraph { a:p<caret> }', 'b', 'error: not-a-node'],
  ['digraph { <a><caret> }', 'b', 'error: not-a-node'],
  ['digraph { node<caret> [shape=box] }', '', 'error: not-a-node'],
];

describe('renameEdits', () => {
  it.each(RENAME_CASES)('of %j to %j gives %j', (source, newName, expected) => {
    expect(renamed(source, newName)).toBe(expected);
  });

  it('gives one edit per occurrence, each with the name as it must be written', () => {
    const model = buildModel('digraph { a -> "a"; a [shape=box] }');
    expect(renameEdits(model, 10, 'my node')).toEqual({
      edits: [
        { start: 10, end: 11, text: '"my node"' },
        { start: 15, end: 18, text: '"my node"' },
        { start: 20, end: 21, text: '"my node"' },
      ],
    });
  });

  it('gives an error value and no edits for an empty name', () => {
    expect(renameEdits(buildModel('digraph { a }'), 10, '')).toEqual({ error: 'empty-name' });
    expect(RENAME_ERRORS).toEqual(['not-a-node', 'empty-name', 'invalid-name']);
  });
});

interface NodesCase {
  name: string | null;
  occurrences: [start: number, end: number][];
  renameTo?: string;
}

describe('the shared cases', () => {
  const shared = cases<NodesCase>('nodes');

  it('are at least 8, each with a cursor, and a text after each rename', () => {
    expect(shared.length).toBeGreaterThanOrEqual(8);
    expect(shared.filter(({ caret }) => caret === null)).toEqual([]);
    expect(shared.filter(({ expected, after }) => (expected.renameTo === undefined) !== (after === null))).toEqual([]);
    expect(shared.filter(({ expected }) => expected.renameTo !== undefined).length).toBeGreaterThanOrEqual(4);
  });

  it.each(shared)('$name', ({ text, caret, expected, after }) => {
    const model = buildModel(text);
    const occurrences = occurrencesAt(model, caret as number);
    expect(occurrences?.name ?? null).toBe(expected.name);
    expect((occurrences?.ranges ?? []).map(({ start, end }) => [start, end])).toEqual(expected.occurrences);
    if (expected.renameTo === undefined) return;
    const result = renameEdits(model, caret as number, expected.renameTo);
    expect(apply(text, result.edits ?? [])).toBe(after);
  });
});
