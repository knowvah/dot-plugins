import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { expect, it } from 'vitest';
import { answer } from '../src/data/answer.js';
import { createColumns } from '../src/data/columns.js';
import { MAX_LISTED } from '../src/data/protocol.js';

const read = (source: string) => createColumns(readGraph(parse(source)));

it('returns every match, and names only the first of them', () => {
  const count = MAX_LISTED + 20;
  const columns = read(`graph { ${Array.from({ length: count }, (_, i) => `n${i}`).join('; ')} }`);
  const all = Array.from({ length: count }, (_, i) => i);
  expect(answer(columns, { type: 'search', text: 'n' })).toEqual({
    nodes: Uint32Array.from(all),
    names: all.slice(0, MAX_LISTED).map((i) => `n${i}`),
  });
});

it('describes a node, and an edge with the names of both ends', () => {
  const columns = read('digraph { a [color=red]; b; a -> b [weight=3] }');
  expect(answer(columns, { type: 'details', kind: 'node', index: 0, nodes: [0] })).toEqual({
    names: ['a'], attributes: [{ key: 'color', value: 'red', html: false }],
  });
  expect(answer(columns, { type: 'details', kind: 'edge', index: 0, nodes: [0, 1] })).toEqual({
    names: ['a', 'b'], attributes: [{ key: 'weight', value: '3', html: false }],
  });
});
