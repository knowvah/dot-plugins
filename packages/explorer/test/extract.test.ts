import { readFileSync } from 'node:fs';
import { parse } from '@knowvah/dot-engine';
import { readGraph } from '@knowvah/dot-engine/api';
import { describe, expect, it } from 'vitest';
import { extract, type SceneData } from '../src/data/extract.js';
import { generateTree } from './helpers/generate.js';
import { GRAPHS_DIR_VARIABLE, REAL_GRAPHS, realGraphPath } from './helpers/graphs.js';
import { growsLinearly } from './helpers/scaling.js';

const extractSource = (source: string | Uint8Array) => extract(readGraph(parse(source)));

function labelsOf({ nodeCount, labels: { text, offsets } }: SceneData): string[] {
  return Array.from({ length: nodeCount }, (_, i) => text.slice(offsets[i], offsets[i + 1]));
}

describe('positions and edges', () => {
  it('centres positions, scales the longer side to 1 and keeps y up', () => {
    const { scene, positioned } = extractSource(
      'digraph { a [pos="10,20"]; b [pos="30,20"]; c [pos="20,30!"]; a -> b; c -> a }',
    );
    expect(positioned).toBe(3);
    expect(scene.directed).toBe(true);
    expect([scene.nodeCount, scene.edgeCount]).toEqual([3, 2]);
    expect([...scene.positions]).toEqual([-0.5, -0.25, 0.5, -0.25, 0, 0.25]);
    expect([...scene.edges]).toEqual([0, 1, 2, 0]);
  });

  it.each([
    ['none', 'graph { a; b; a -- b }', 0],
    ['some', 'graph { a [pos="0,0"]; b; c [pos="4,2"] }', 2],
    ['malformed', 'graph { a [pos="0,0"]; b [pos="oops"]; c [pos="1"]; d [pos=""]; e [pos="nan,1"] }', 1],
  ])('counts positions exactly: %s', (_, source, expected) => {
    const { scene, positioned } = extractSource(source);
    expect(positioned).toBe(expected);
    expect(scene.positions.every(Number.isFinite)).toBe(true);
  });

  it.each([
    ['one node', 'graph { a [pos="7,9"] }', [0, 0]],
    ['one point', 'graph { a [pos="7,9"]; b [pos="7,9"] }', [0, 0, 0, 0]],
    ['a vertical line', 'graph { a [pos="7,0"]; b [pos="7,8"] }', [0, -0.5, 0, 0.5]],
    ['the largest numbers', 'graph { a [pos="1e308,1e308"]; b [pos="-1e308,1e308"] }', [0.5, 0, -0.5, 0]],
  ])('keeps every position finite: %s', (_, source, expected) => {
    expect([...extractSource(source).scene.positions]).toEqual(expected);
  });

  it('keeps detail that 32-bit numbers would lose far from the origin', () => {
    const { scene } = extractSource('graph { a [pos="100000000,0"]; b [pos="100000001,0"]; c [pos="100000004,0"] }');
    expect([...scene.positions]).toEqual([-0.5, 0, -0.25, 0, 0.5, 0]);
  });

  it('handles an empty graph, repeated nodes and undeclared ends of edges', () => {
    const empty = extractSource('graph {}');
    expect(empty).toEqual({
      positioned: 0,
      scene: {
        nodeCount: 0, edgeCount: 0, directed: false, positions: new Float32Array(),
        edges: new Uint32Array(), labels: { text: '', offsets: new Uint32Array(1) },
        geometry: {
          frame: { unit: 1 / 72, left: 0, bottom: 0, turned: false }, backdrop: [], images: new Map(), sizes: new Float32Array(), outlines: new Uint8Array(),
          curves: new Float32Array(), curveStarts: new Uint32Array(1),
          nodeFills: new Uint8ClampedArray(), nodeLines: new Uint8ClampedArray(), edgeLines: new Uint8ClampedArray(),
          hasSteps: false, bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
        },
      },
    });
    const { scene } = extractSource('graph { a [pos="0,0"]; a [pos="1,1"]; a -- z; a -- a }');
    expect(scene.nodeCount).toBe(2);
    expect([...scene.edges]).toEqual([0, 1, 0, 0]);
  });
});

describe('labels', () => {
  it.each([
    ['plain', 'a [label="Main St"]', 'Main St'],
    ['missing', 'a', 'a'],
    ['empty', 'a [label=""]', ''],
    ['\\N', 'a [label="<\\N> and \\N"]', '<a> and a'],
    ['an escaped backslash before N', 'a [label="\\\\N"]', '\\\\N'],
    ['a name that looks like a replacement pattern', '"$&" [label="[\\N]"]', '[$&]'],
    ['an HTML label', 'a [label=<<b>bold</b>>]', 'a'],
    ['markup in a plain label', 'a [label="<img src=x onerror=alert(1)>"]', '<img src=x onerror=alert(1)>'],
    ['an inherited default', 'node [label="same"]; a', 'same'],
    ['Japanese', 'a [label="東京"]', '東京'],
    ['a character outside the basic plane', '"𝒳🚀"', '𝒳🚀'],
  ])('%s', (_, statement, expected) => {
    expect(labelsOf(extractSource(`graph { ${statement} }`).scene)).toEqual([expected]);
  });

  it('keeps neighbouring labels apart', () => {
    const { scene } = extractSource('graph { a [label="é"]; b [label=""]; c [label="🚀x"]; d }');
    expect(labelsOf(scene)).toEqual(['é', '', '🚀x', 'd']);
    expect(scene.labels.offsets).toHaveLength(5);
  });
});

it('takes time in proportion to the size of the graph', () => {
  const prepare = (nodes: number) => {
    const reader = readGraph(parse(generateTree(nodes, 1)));
    return () => extract(reader);
  };
  expect(growsLinearly(1_000, prepare)).toBe(true);
});

for (const { name, nodes, edges } of REAL_GRAPHS) {
  const path = realGraphPath(name);
  const title = `reads ${name}.gv${path ? '' : ` (SKIPPED: set ${GRAPHS_DIR_VARIABLE})`}`;
  it.skipIf(!path)(title, { timeout: 120_000 }, () => {
    const { scene, positioned } = extractSource(new Uint8Array(readFileSync(path!)));
    expect([scene.nodeCount, scene.edgeCount, positioned]).toEqual([nodes, edges, nodes]);
    expect(scene.positions.every((value) => Math.abs(value) <= 0.5)).toBe(true);
    expect(scene.edges.every((node) => node < nodes)).toBe(true);
  });
}
