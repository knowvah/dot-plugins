import { readFileSync } from 'node:fs';
import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { describe, expect, it } from 'vitest';
import { attributesOf, createColumns, nameOf } from '../src/data/columns.js';
import { search } from '../src/data/search.js';
import { generateTree } from './helpers/generate.js';
import { GRAPHS_DIR_VARIABLE, REAL_GRAPHS, realGraphPath } from './helpers/graphs.js';
import { growsLinearly } from './helpers/scaling.js';

const read = (source: string | Uint8Array) => createColumns(readGraph(parse(source)));
/** The names of the nodes found. */
function find(source: string, text: string): string[] {
  const columns = read(source);
  return [...search(columns, text)].map((node) => nameOf(columns, node));
}

const HOSTS = `graph {
  alpha [HOST="Verizon.example", IP="10.0.0.1", pos="42,7"];
  beta [HOST="other.example", note="via verizon", pos="1,2"];
  Verizon [pos="3,4"];
  delta [HOST="", pos="5,6"];
}`;

describe('plain text', () => {
  it.each([
    ['names and attributes, ignoring case', 'VERIZON', ['alpha', 'beta', 'Verizon']],
    ['part of a value', '0.0.1', ['alpha']],
    ['nothing in pos', '42', []],
    ['nothing at all', 'zzz', []],
    ['an empty search', '', []],
  ])('finds %s', (_, text, expected) => {
    expect(find(HOSTS, text)).toEqual(expected);
  });

  it('does not match across two values, or across two nodes', () => {
    const source = 'graph { ab [k="cd"]; cd [k="ab"]; ab2 [k="x"] }';
    expect(find(source, 'abcd')).toEqual([]);
    expect(find(source, 'cdab')).toEqual([]);
    expect(find('graph { aab; ab }', 'ab')).toEqual(['aab', 'ab']);
    expect(find('graph { xa; aab }', 'aab')).toEqual(['aab']);
  });

  it.each([
    ['a letter that grows in lower case', 'graph { "İİ"; b [k="target"] }', 'target', ['b']],
    ['a final sigma', 'graph { "ΟΔΟΣ"; "ΟΔΟΣΑ" }', 'οδος', ['ΟΔΟΣ', 'ΟΔΟΣΑ']],
    ['emoji', 'graph { "a🚀b"; c }', '🚀', ['a🚀b']],
  ])('handles %s', (_, source, text, expected) => {
    expect(find(source, text)).toEqual(expected);
  });
});

describe('filters', () => {
  it.each([
    ['one attribute only', 'HOST=verizon', ['alpha']],
    ['whatever the case of its name', 'host=VERIZON', ['alpha']],
    ['pos, when asked', 'pos=42', ['alpha']],
    ['every node that has a value', 'HOST=', ['alpha', 'beta']],
  ])('searches %s', (_, text, expected) => {
    expect(find(HOSTS, text)).toEqual(expected);
  });

  it('splits at the first equals sign', () => {
    expect(find('graph { a [url="x?q=1"]; b [url="x?q=2"] }', 'url=q=2')).toEqual(['b']);
  });

  it('searches the text as typed if no attribute has that name', () => {
    expect(find('graph { a [url="x?q=1"]; b [url="q"] }', 'q=1')).toEqual(['a']);
    expect(find('graph { a [k="=x"] }', '=x')).toEqual(['a']);
  });

  it('does not take an edge attribute for a node attribute', () => {
    expect(find('graph { a -- b [weight=3]; c [k="weight=3"] }', 'weight=3')).toEqual(['c']);
  });
});

describe('attributes', () => {
  it('gives back every value of a node, with HTML flagged and defaults resolved', () => {
    const columns = read('graph { node [shape=box]; a [label=<<b>x</b>>, pos="1.50,2"]; b [shape=oval] }');
    expect(nameOf(columns, 0)).toBe('a');
    expect(attributesOf(columns.nodes, 0)).toEqual(expect.arrayContaining([
      { key: 'shape', value: 'box', html: false },
      { key: 'label', value: '<b>x</b>', html: true },
      { key: 'pos', value: '1.50,2', html: false },
    ]));
    expect(attributesOf(columns.nodes, 1)).toContainEqual({ key: 'shape', value: 'oval', html: false });
  });

  it('finds the right value when only some nodes have the attribute', () => {
    const columns = read('graph { a [k=1]; b; c [k=3]; d [k=4]; e }');
    const values = [0, 1, 2, 3, 4].map((node) => attributesOf(columns.nodes, node).map(({ value }) => value));
    expect(values).toEqual([['1'], [], ['3'], ['4'], []]);
  });

  it('gives back the values of an edge', () => {
    const columns = read('digraph { a -> b [color=red]; b -> a }');
    expect(attributesOf(columns.edges, 0)).toEqual([{ key: 'color', value: 'red', html: false }]);
  });

  it('handles a graph without nodes', () => {
    expect([...search(read('graph {}'), 'a')]).toEqual([]);
  });
});

it('searches in time proportional to the size of the graph', () => {
  const prepare = (nodes: number) => {
    const columns = read(generateTree(nodes, 1));
    search(columns, 'warm up');
    return () => search(columns, 'o');
  };
  // Reading the larger graph takes far longer than searching it, so keep it small.
  expect(growsLinearly(1_000, prepare)).toBe(true);
});

const LIMIT_MS = 100;
for (const { name, nodes } of REAL_GRAPHS) {
  const path = realGraphPath(name);
  const title = `searches ${name}.gv within ${LIMIT_MS} ms${path ? '' : ` (SKIPPED: set ${GRAPHS_DIR_VARIABLE})`}`;
  it.skipIf(!path)(title, { timeout: 120_000 }, () => {
    const columns = read(new Uint8Array(readFileSync(path!)));
    const times = ['1', 'e', 'pos=1', 'not in the file'].map((text) => {
      const start = performance.now();
      search(columns, text);
      return performance.now() - start;
    });
    expect(Math.max(...times)).toBeLessThan(LIMIT_MS);
    expect(search(columns, 'pos=')).toHaveLength(nodes);
  });
}
