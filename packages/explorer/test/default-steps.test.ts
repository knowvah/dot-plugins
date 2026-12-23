import { expect, it } from 'vitest';
import { edgeSteps, nodeSteps } from '../src/logic/default-steps.js';
import type { DrawStep } from '../src/logic/xdot.js';
import { sceneOf } from './helpers/scenes.js';

/** Positions are kept in 32 bits, so the numbers come back almost the same. */
const rounded = (steps: DrawStep[]) =>
  JSON.parse(JSON.stringify(steps, (_, value: unknown) => (typeof value === 'number' ? Math.round(value * 100) / 100 + 0 : value))) as DrawStep[];
const FAR = 'z [pos="400,300", width=1, height=1]';
const nodeOf = (attributes: string) => rounded(nodeSteps(sceneOf(`digraph { a [pos="100,50", ${attributes}]; ${FAR} }`), 0));

it('draws an oval with its label in the middle', () => {
  expect(nodeOf('width=1, height=0.5')).toEqual([
    { op: 'fill', paint: '#00000000' },
    { op: 'pen', paint: '#000000ff' },
    { op: 'oval', filled: true, x: 100, y: 50, rx: 36, ry: 18 },
    { op: 'font', name: 'Times-Roman', size: 14 },
    { op: 'pen', paint: '#000000' },
    { op: 'text', x: 100, y: 45.8, align: 0, width: 0, text: 'a' },
  ]);
});

it('draws a box, and lines of text as they are aligned', () => {
  const steps = nodeOf(String.raw`width=2, height=1, shape=box, label="one\ltwo\\\rthree\n"`);
  expect(steps[2]).toEqual({ op: 'polygon', filled: true, points: [28, 14, 172, 14, 172, 86, 28, 86] });
  expect(steps.slice(5)).toEqual([
    { op: 'text', x: 36, y: 62.6, align: -1, width: 0, text: 'one' },
    { op: 'text', x: 164, y: 45.8, align: 1, width: 0, text: 'two\\' },
    { op: 'text', x: 100, y: 29, align: 0, width: 0, text: 'three' },
  ]);
});

it('draws only what a node has', () => {
  expect(nodeOf('width=1, height=0.5, shape=plaintext').map(({ op }) => op)).toEqual(['font', 'pen', 'text']);
  expect(nodeOf('width=1, height=0.5, label=""').map(({ op }) => op)).toEqual(['fill', 'pen', 'oval']);
  expect(nodeOf('width=0.05, height=0.05').map(({ op }) => op)).toEqual(['fill', 'pen', 'oval']);
});

const edgeOf = (kind: string, edge: string) =>
  rounded(edgeSteps(sceneOf(`${kind} { node [width=0, height=0]; a [pos="0,0"]; b [pos="100,0"]; ${edge} }`), 0));

it('draws a curve, and an arrowhead that points the way the curve ends', () => {
  const steps = edgeOf('digraph', 'a -> b [pos="0,0 0,50 100,50 100,0"]');
  expect(steps).toEqual([
    { op: 'pen', paint: '#000000ff' },
    { op: 'fill', paint: '#000000ff' },
    { op: 'curve', filled: false, points: [0, 0, 0, 50, 100, 50, 100, 0] },
    { op: 'polygon', filled: true, points: [100, 0, 103.5, 10, 96.5, 10] },
  ]);
});

it('draws no arrowhead without a direction, and nothing for an edge without length', () => {
  expect(edgeOf('graph', 'a -- b').map(({ op }) => op)).toEqual(['pen', 'fill', 'curve']);
  expect(edgeOf('digraph', 'a -> b [pos="0,0 5,5 9,9 9,9"]').map(({ op }) => op)).toEqual(['pen', 'fill', 'curve']);
  expect(edgeOf('digraph', 'a -> a')).toEqual([]);
});
