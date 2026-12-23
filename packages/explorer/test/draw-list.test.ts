import { expect, it } from 'vitest';
import type { SceneData } from '../src/data/extract.js';
import { coloredCurves, coloredNodes, curvesOf, someNodes } from '../src/render/draw-list.js';
import { sceneOf } from './helpers/scenes.js';

const CURVES = 'a -> b [_draw_="c 7 -#ff0000 "]; b -> c [pos="4,0 4,1 4,1 4,2 4,3 3,3 0,3", _draw_="c 7 -#0000ff "]';
const scene: SceneData = sceneOf(`digraph {
  node [width=0.01, height=0.02]; a [pos="0,0", shape=box, _draw_="C 7 -#00ff00 E 0 0 1 1"]; b [pos="4,0"]; c [pos="4,2"]; ${CURVES}
}`);

it('gives every piece of an edge the color of the edge', () => {
  const { length, attributes } = coloredCurves(scene);
  expect(length).toBe(3);
  expect(attributes.getStart).toMatchObject({ value: scene.geometry.curves, size: 4, stride: 32, offset: 0 });
  expect(attributes.getEnd).toMatchObject({ value: scene.geometry.curves, size: 4, stride: 32, offset: 16 });
  expect([...attributes.getColor.value]).toEqual([255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255]);
});

it('finds the curves of one edge', () => {
  expect([0, 1].map((edge) => curvesOf(scene, edge).length)).toEqual([8, 16]);
  expect(curvesOf(scene, 1)[0]).toBeCloseTo(scene.positions[2]!);
});

it('describes every node, and chosen ones in the order asked', () => {
  const all = coloredNodes(scene).attributes;
  expect([...all.getOutline.value]).toEqual([1, 0, 0]);
  expect([...all.getFillColor.value.subarray(0, 8)]).toEqual([0, 255, 0, 255, 0, 0, 0, 0]);
  const { length, attributes } = someNodes(scene, [2, 0]);
  expect(length).toBe(2);
  expect([...attributes.getPosition.value]).toEqual([0.5, 0.25, -0.5, -0.25]);
  expect([...attributes.getOutline.value]).toEqual([0, 1]);
  expect([...attributes.getSize.value]).toEqual([...scene.geometry.sizes.subarray(4), ...scene.geometry.sizes.subarray(0, 2)]);
});

it('is empty without edges or nodes', () => {
  expect(coloredCurves(sceneOf('graph { a [pos="0,0"] }')).length).toBe(0);
  expect(someNodes(scene, new Uint32Array()).length).toBe(0);
});
