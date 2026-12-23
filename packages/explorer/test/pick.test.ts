import { expect, it } from 'vitest';
import { buildEdgeIndex, buildNodeIndex, openIndex } from '../src/data/spatial.js';
import { type Point, toScreen } from '../src/logic/camera.js';
import { closestNode, EDGE_REACH, NODE_REACH, pick } from '../src/logic/pick.js';
import { fitScene, sceneOf } from './helpers/scenes.js';

const SIZE = { width: 1000, height: 1000 };

/** Fits a graph, and picks at an offset in pixels from a point halfway or so between two nodes. */
function setUp(source: string) {
  const scene = sceneOf(source);
  const nodes = openIndex(buildNodeIndex(scene));
  const edges = openIndex(buildEdgeIndex(scene));
  const view = fitScene(scene, SIZE);
  const screenOf = (node: number): Point =>
    toScreen(view, SIZE, { x: scene.positions[node * 2]!, y: scene.positions[node * 2 + 1]! });
  return {
    screenOf,
    pickAt: (point: Point) => pick({ scene, nodes, edges }, view, SIZE, point),
    between(a: number, b: number, part = 0.5): Point {
      const [from, to] = [screenOf(a), screenOf(b)];
      return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
    },
  };
}
const moved = ({ x, y }: Point, dx: number, dy: number): Point => ({ x: x + dx, y: y + dy });

it.each([['ellipse', 0.5], ['box', 1]])('picks a node up to a few pixels from its outline: %s', (shape, cornerPart) => {
  // One inch wide and half an inch high, at 0.9 * 1000 / (1000 + 72) pixels per point.
  const { pickAt, screenOf } = setUp(`graph { node [shape=${shape}, width=1, height=0.5]; a [pos="0,0"]; b [pos="1000,0"] }`);
  const pixels = 900 / 1072;
  const node = { kind: 'node', index: 1 };
  expect(pickAt(screenOf(1))).toEqual(node);
  expect(pickAt(moved(screenOf(1), 0, 18 * pixels + NODE_REACH - 0.5))).toEqual(node);
  expect(pickAt(moved(screenOf(1), 0, 18 * pixels + NODE_REACH + 0.5))).toBeUndefined();
  expect(pickAt(moved(screenOf(1), 36 * pixels + NODE_REACH - 0.5, 0))).toEqual(node);
  // Near the corner of the box around it, which is outside an oval.
  expect(pickAt(moved(screenOf(1), 35 * pixels, 17 * pixels))).toEqual(cornerPart === 1 ? node : undefined);
});

it('picks an edge along its curve, not along the line between its nodes', () => {
  const { pickAt, between } = setUp(
    'graph { node [width=0.1, height=0.1]; a [pos="0,0"]; b [pos="1000,0"]; a -- b [pos="0,0 0,800 1000,800 1000,0"] }',
  );
  const middle = between(0, 1);
  expect(pickAt(middle)).toBeUndefined();
  // Halfway, a curve has gone three quarters of the way to its control points.
  const { x, y } = { x: middle.x, y: middle.y - 600 * (900 / 1007.2) };
  expect(pickAt({ x, y })).toEqual({ kind: 'edge', index: 0 });
  expect(pickAt({ x, y: y + EDGE_REACH + 1 })).toBeUndefined();
});

it('picks the nearest of several nodes, and the first of two at one place', () => {
  const { pickAt, screenOf } = setUp('graph { node [width=0.05, height=0.05]; a [pos="0,0"]; b [pos="1000,0"]; c [pos="1006,0"]; d [pos="1006,0"] }');
  expect(pickAt(moved(screenOf(1), 1, 0))).toEqual({ kind: 'node', index: 1 });
  expect(pickAt(moved(screenOf(2), -1, 0))).toEqual({ kind: 'node', index: 2 });
});

it('picks an edge near its line, not merely inside the box around it', () => {
  const { pickAt, between, screenOf } = setUp('graph { node [width=0.05, height=0.05]; a [pos="0,0"]; b [pos="1000,1000"]; a -- b }');
  expect(pickAt(between(0, 1))).toEqual({ kind: 'edge', index: 0 });
  expect(pickAt(moved(between(0, 1), 0, EDGE_REACH))).toEqual({ kind: 'edge', index: 0 });
  expect(pickAt(moved(between(0, 1), 100, 100))).toBeUndefined();
  // Beyond its end, where the endless line would still pass.
  expect(pickAt(moved(screenOf(1), 20, -20))).toBeUndefined();
});

it('prefers a node to an edge when both are near', () => {
  const { pickAt, screenOf } = setUp('graph { node [width=0.05, height=0.05]; a [pos="0,0"]; b [pos="1000,0"]; a -- b }');
  expect(pickAt(moved(screenOf(1), -5, 0))).toEqual({ kind: 'node', index: 1 });
  expect(pickAt(moved(screenOf(1), -12, 0))).toEqual({ kind: 'edge', index: 0 });
});

it('picks the nearest of several edges, and copes with an edge from a node to itself', () => {
  const { pickAt, between } = setUp(
    'graph { node [width=0.05, height=0.05]; a [pos="0,0"]; b [pos="1000,0"]; c [pos="0,5"]; d [pos="1000,5"]; a -- b; c -- d; a -- a }',
  );
  expect(pickAt(moved(between(0, 1), 0, 1))).toEqual({ kind: 'edge', index: 0 });
  expect(pickAt(moved(between(2, 3), 0, -1))).toEqual({ kind: 'edge', index: 1 });
});

it('picks nothing in an empty graph', () => {
  expect(setUp('graph {}').pickAt({ x: 500, y: 500 })).toBeUndefined();
});

it('finds the node closest to a point, however far', () => {
  const scene = sceneOf('graph { a [pos="0,0"]; b [pos="100,0"]; c [pos="100,100"] }');
  expect(closestNode(scene, { x: 9, y: 9 })).toBe(2);
  expect(closestNode(scene, { x: 0.4, y: -0.5 })).toBe(1);
  expect(closestNode(sceneOf('graph {}'), { x: 0, y: 0 })).toBeUndefined();
});
