import { expect, it } from 'vitest';
import { edgeEndPoints, pointsOf } from '../src/render/draw-list.js';
import { generateTree, seeded } from './helpers/generate.js';
import { sceneOf } from './helpers/scenes.js';

it('gives every edge the positions of its tail and head', () => {
  const scene = sceneOf('digraph { a [pos="0,0"]; b [pos="4,0"]; c [pos="4,2"]; a -> b; c -> a; b -> b }');
  expect([...edgeEndPoints(scene)]).toEqual([
    -0.5, -0.25, 0.5, -0.25,
    0.5, 0.25, -0.5, -0.25,
    0.5, -0.25, 0.5, -0.25,
  ]);
});

it('matches a lookup of each end on a larger graph', () => {
  const scene = sceneOf(generateTree(500, 9));
  const ends = edgeEndPoints(scene);
  expect(ends).toHaveLength(scene.edgeCount * 4);
  const random = seeded(1);
  for (let i = 0; i < 100; i++) {
    const end = Math.floor(random() * scene.edges.length);
    const node = scene.edges[end]!;
    expect([ends[end * 2], ends[end * 2 + 1]]).toEqual([scene.positions[node * 2], scene.positions[node * 2 + 1]]);
  }
});

it('is empty without edges', () => {
  expect(edgeEndPoints(sceneOf('graph { a [pos="0,0"] }'))).toHaveLength(0);
});

it('gives the positions of chosen nodes, in the order asked', () => {
  const scene = sceneOf('graph { a [pos="0,0"]; b [pos="4,0"]; c [pos="4,2"] }');
  expect([...pointsOf(scene, [2, 0])]).toEqual([0.5, 0.25, -0.5, -0.25]);
  expect(pointsOf(scene, new Uint32Array())).toHaveLength(0);
});
