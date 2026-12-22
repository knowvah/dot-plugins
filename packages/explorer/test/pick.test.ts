import { expect, it } from 'vitest';
import { buildEdgeIndex, buildIndex, openIndex } from '../src/data/spatial.js';
import { fitView, type Point, toScreen } from '../src/logic/camera.js';
import { EDGE_REACH, NODE_REACH, pick } from '../src/logic/pick.js';
import { NODE_RADIUS } from '../src/logic/sizes.js';
import { sceneOf } from './helpers/scenes.js';

const SIZE = { width: 1000, height: 1000 };

/** Fits a graph, and picks at an offset in pixels from a point halfway or so between two nodes. */
function setUp(source: string) {
  const scene = sceneOf(source);
  const nodes = openIndex(buildIndex(scene.positions));
  const edges = openIndex(buildEdgeIndex(scene));
  const view = fitView(scene.positions, SIZE);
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

it('picks a node up to a few pixels from its rim', () => {
  const { pickAt, screenOf } = setUp('graph { a [pos="0,0"]; b [pos="100,0"] }');
  const reach = NODE_RADIUS + NODE_REACH;
  expect(pickAt(screenOf(1))).toEqual({ kind: 'node', index: 1 });
  expect(pickAt(moved(screenOf(1), 0, reach - 0.5))).toEqual({ kind: 'node', index: 1 });
  expect(pickAt(moved(screenOf(1), 0, reach + 0.5))).toBeUndefined();
  // Inside the square that is searched, but not inside the circle.
  expect(pickAt(moved(screenOf(1), reach - 1, reach - 1))).toBeUndefined();
});

it('picks the nearest of several nodes, and the first of two at one place', () => {
  const { pickAt, screenOf } = setUp('graph { a [pos="0,0"]; b [pos="1000,0"]; c [pos="1006,0"]; d [pos="1006,0"] }');
  expect(pickAt(moved(screenOf(1), 1, 0))).toEqual({ kind: 'node', index: 1 });
  expect(pickAt(moved(screenOf(2), -1, 0))).toEqual({ kind: 'node', index: 2 });
});

it('picks an edge near its line, not merely inside the box around it', () => {
  const { pickAt, between, screenOf } = setUp('graph { a [pos="0,0"]; b [pos="100,100"]; a -- b }');
  expect(pickAt(between(0, 1))).toEqual({ kind: 'edge', index: 0 });
  expect(pickAt(moved(between(0, 1), 0, EDGE_REACH))).toEqual({ kind: 'edge', index: 0 });
  expect(pickAt(moved(between(0, 1), 100, 100))).toBeUndefined();
  // Beyond its end, where the endless line would still pass.
  expect(pickAt(moved(screenOf(1), 20, -20))).toBeUndefined();
});

it('prefers a node to an edge when both are near', () => {
  const { pickAt, screenOf } = setUp('graph { a [pos="0,0"]; b [pos="100,0"]; a -- b }');
  expect(pickAt(moved(screenOf(1), -5, 0))).toEqual({ kind: 'node', index: 1 });
  expect(pickAt(moved(screenOf(1), -12, 0))).toEqual({ kind: 'edge', index: 0 });
});

it('picks the nearest of several edges, and copes with an edge from a node to itself', () => {
  const { pickAt, between } = setUp(
    'graph { a [pos="0,0"]; b [pos="100,0"]; c [pos="0,0.5"]; d [pos="100,0.5"]; a -- b; c -- d; a -- a }',
  );
  expect(pickAt(moved(between(0, 1), 0, 1))).toEqual({ kind: 'edge', index: 0 });
  expect(pickAt(moved(between(2, 3), 0, -1))).toEqual({ kind: 'edge', index: 1 });
});

it('picks nothing in an empty graph', () => {
  expect(setUp('graph {}').pickAt({ x: 500, y: 500 })).toBeUndefined();
});
