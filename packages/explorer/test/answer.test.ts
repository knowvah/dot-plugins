import { parse, render } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { expect, it } from 'vitest';
import { answer } from '../src/data/answer.js';
import { createColumns } from '../src/data/columns.js';
import { type Details, type Drawings, MAX_LISTED } from '../src/data/protocol.js';
import { parseXdot } from '../src/logic/xdot.js';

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

it('keeps drawing steps out of details and search, and gives them in drawing order', () => {
  const drawn = render(parse('digraph { a; b; a -> b [label=x] }'), 'xdot', { engine: 'dot' });
  const columns = read(drawn);
  const keys = (kind: 'node' | 'edge') => {
    const details = answer(columns, { type: 'details', kind, index: 0, nodes: [] }) as Details;
    return details.attributes.map(({ key }) => key).sort();
  };
  expect(keys('node')).toEqual(['height', 'label', 'pos', 'width']);
  expect(keys('edge')).toEqual(['label', 'lp', 'pos']);
  expect(answer(columns, { type: 'search', text: 'Times-Roman' })).toEqual({ nodes: new Uint32Array(), names: [] });

  const drawings = answer(columns, { type: 'drawings', nodes: Uint32Array.of(1), edges: Uint32Array.of(0) }) as Drawings;
  const kindsOf = (texts: string[]) => texts.map((text) => parseXdot(text).at(-1)!.op);
  expect(drawings.nodes.map(kindsOf)).toEqual([['oval', 'text']]);
  expect(drawings.edges.map(kindsOf)).toEqual([['curve', 'polygon', 'text']]);
});

it('has empty drawings for a file without any', () => {
  const columns = read('graph { a [pos="0,0", _draw_=""] }');
  expect(answer(columns, { type: 'drawings', nodes: Uint32Array.of(0), edges: new Uint32Array() })).toEqual({ nodes: [[]], edges: [] });
});
