import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { expect, it } from 'vitest';
import { generateMesh, generateTree } from './helpers/generate.js';

const read = (source: string) => readGraph(parse(source));

it.each([generateMesh, generateTree])('%o repeats exactly for one seed and differs for another', (generate) => {
  expect(generate(50, 7)).toBe(generate(50, 7));
  expect(generate(50, 7)).not.toBe(generate(50, 8));
});

it('makes a mesh with about three edges per node, all positioned', () => {
  const reader = read(generateMesh(400, 1));
  expect(reader.nodeCount).toBe(400);
  expect(reader.edgeCount).toBe(3 * 19 * 19 + 2 * 19);
  expect([...reader.nodes()].filter((node) => node.position())).toHaveLength(400);
});

it('makes a tree with labels, made-up attributes and at least one hub', () => {
  const reader = read(generateTree(400, 1));
  expect(reader.nodeCount).toBe(400);
  expect(reader.edgeCount).toBe(399);
  const [first] = reader.nodes();
  expect([...first!.attributes()].map(({ key }) => key).sort()).toEqual(['label', 'pos', 'region']);
  const degree = new Array<number>(400).fill(0);
  for (const { tail, head } of reader.edges()) {
    degree[tail]!++;
    degree[head]!++;
  }
  expect(Math.max(...degree)).toBeGreaterThan(10);
});
