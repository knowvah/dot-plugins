import { expect, it } from 'vitest';
import { drawOrder, edgeId } from '../src/logic/draw-order.js';
import { sceneOf } from './helpers/scenes.js';

it('draws each node, then its edges, each after the node it leads to', () => {
  const scene = sceneOf('digraph { node [pos="0,0"]; a; b; c; d; c -> a; a -> d; a -> a; b -> c }');
  const [ca, ad, aa, bc] = [0, 1, 2, 3].map((edge) => edgeId(scene, edge));
  const places = drawOrder(scene);
  const ids = [...places.keys()].sort((one, other) => places[one]! - places[other]!);
  expect(ids).toEqual([0, 3, ad, aa, 1, 2, bc, ca]);
});

it('is empty for an empty graph', () => {
  expect(drawOrder(sceneOf('graph {}'))).toHaveLength(0);
});
