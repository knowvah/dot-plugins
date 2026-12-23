import { parse, render } from '@knowvah/dot-engine';
import { describe, expect, it } from 'vitest';
import type { SceneData } from '../src/data/extract.js';
import { OUTLINE } from '../src/logic/outline.js';
import { sceneOf } from './helpers/scenes.js';

/** Back to the file's points, so expectations can be read next to the source. */
function inPoints({ geometry }: SceneData) {
  const { frame: { unit, left, bottom }, sizes, curves, curveStarts } = geometry;
  const round = (value: number) => Math.round(value * 100) / 100;
  const points = Array.from(curves, (value, i) => round((value - (i % 2 === 0 ? left : bottom)) / unit));
  return {
    sizes: Array.from(sizes, (value) => round(value / unit)),
    curves: Array.from({ length: curveStarts.length - 1 }, (_, i) => points.slice(curveStarts[i]! * 8, curveStarts[i + 1]! * 8)),
  };
}

const SIZED = 'node [width=1, height=0.5]; a [pos="0,0"]; b [pos="300,0"]; c [pos="0,-300"]';

describe('sizes', () => {
  it('reads sizes in inches, and which shapes are boxes or not drawn', () => {
    const scene = sceneOf(
      'graph { a [pos="0,0", width=1, height=0.5]; b [pos="500,0", width=2, height=2, shape=box]; c [pos="0,9", width=1, height=1, shape=plaintext]; d [pos="0,99", width=1, height=1, shape=diamond] }',
    );
    expect(inPoints(scene).sizes).toEqual([72, 36, 144, 144, 72, 72, 72, 72]);
    expect([...scene.geometry.outlines]).toEqual([OUTLINE.oval, OUTLINE.box, OUTLINE.none, OUTLINE.oval]);
  });

  it('makes up a size that fits the label if the file has none, or a broken one', () => {
    const { sizes } = inPoints(sceneOf(
      String.raw`graph { a [pos="0,0", width=1, height=1]; b [pos="900,0", width=-1, height=x]; c [pos="0,900", label="a long label\nof two lines", shape=box]; d [pos="9,9", shape=point] }`,
    ));
    expect(sizes.slice(2, 4)).toEqual([54, 36]);
    expect(sizes[4]).toBeGreaterThan(12 * 6);
    expect(sizes[5]).toBeGreaterThan(2 * 14);
    expect(sizes.slice(6)).toEqual([3.6, 3.6]);
  });

  it('shrinks nodes to fit between neighbours, only if the file gives no sizes', () => {
    const chain = (more: string) => sceneOf(`graph { ${more} a [pos="0,0"]; b [pos="10,0"]; c [pos="20,0"]; a -- b -- c }`);
    // Neighbours are 0.5 apart in the scene.
    const [width] = chain('').geometry.sizes;
    expect(width).toBeCloseTo(0.5 / 1.8);
    expect(chain('node [width=0.75, height=0.5];').geometry.sizes[0]).toBeCloseTo(54 / 20);
    expect(sceneOf('graph { a [pos="0,0"]; b [pos="1000,0"]; a -- b }').geometry.sizes[0]).toBeCloseTo(0.054);
  });

  it('spreads nodes without edges as if evenly', () => {
    const { sizes } = sceneOf('graph { a [pos="0,0"]; b [pos="1,0"]; c [pos="0,1"]; d [pos="1,1"]; a -- a }').geometry;
    expect(sizes[0]).toBeCloseTo(0.5 / 1.8);
  });
});

describe('curves', () => {
  it('reads the curves of the file up to the tips of the arrows', () => {
    const { curves } = inPoints(sceneOf(`digraph { ${SIZED} a -> b [pos="e,264,0 36,0 100,50 200,50 254,0"]; c -> a [pos="0,-282 0,-200 0,-100 0,-18"] }`));
    expect(curves).toEqual([
      [36, 0, 100, 50, 200, 50, 254, 0, 254, 0, 257.33, 0, 260.67, 0, 264, 0],
      [0, -282, 0, -200, 0, -100, 0, -18],
    ]);
  });

  it('draws a straight line between outlines for an edge without a usable curve', () => {
    const { curves } = inPoints(sceneOf(`graph { ${SIZED} a -- b; a -- b [pos="oops"]; c -- a; a -- a }`));
    const across = [36, 0, 112, 0, 188, 0, 264, 0];
    expect(curves).toEqual([across, across, [0, -282, 0, -194, 0, -106, 0, -18], []]);
  });

  it('stops at the corner of a box, and leaves out a line between nodes that overlap', () => {
    const { curves } = inPoints(sceneOf(
      'graph { node [width=1, height=1, shape=box]; a [pos="0,0"]; b [pos="300,300"]; c [pos="310,310"]; a -- b; b -- c }',
    ));
    expect(curves[0]!.slice(0, 2)).toEqual([36, 36]);
    expect(curves[0]!.slice(-2)).toEqual([264, 264]);
    expect(curves[1]).toEqual([]);
  });

  it('puts a point on the outline of an oval', () => {
    const [curve] = inPoints(sceneOf('graph { node [width=2, height=1]; a [pos="0,0"]; b [pos="900,900"]; a -- b }')).curves;
    const [x, y] = curve as [number, number];
    expect((x / 72) ** 2 + (y / 36) ** 2).toBeCloseTo(1, 2);
  });
});

it.each(['dot', 'neato'])('agrees with a layout by %s: curves end near their nodes', (engine) => {
  const scene = sceneOf(render(parse('digraph { a -> b -> c -> a; b -> d; d -> d }'), 'dot', { engine }));
  const { sizes, curves, curveStarts, frame } = scene.geometry;
  expect(inPoints(scene).sizes.slice(0, 2)).toEqual([54, 36]);
  for (let edge = 0; edge < scene.edgeCount; edge++) {
    const at = curveStarts[edge]! * 8;
    const tail = scene.edges[edge * 2]!;
    const distance = Math.hypot(curves[at]! - scene.positions[tail * 2]!, curves[at + 1]! - scene.positions[tail * 2 + 1]!);
    expect(distance).toBeLessThan(sizes[tail * 2]! / 2 + 2 * frame.unit);
  }
});

it('knows whether the file says how to draw its items', () => {
  const hasSteps = (attributes: string) => sceneOf(`graph { a [pos="0,0"]; b [pos="9,9"]; ${attributes} }`).geometry.hasSteps;
  expect(['', 'a [_draw_=""]', 'a [_ldraw_="c 7 -#000000 "]', 'a [_draw_="c 7 -#000000 "]', 'a -- b [_draw_="c 7 -#000000 "]'].map(hasSteps))
    .toEqual([false, false, true, true, true]);
});

it('uses the colors of the preview, and fills a point that has no steps', () => {
  const { nodeLines, nodeFills, edgeLines } = sceneOf(`graph {
    a [pos="0,0", color=green, _draw_="c 7 -#00ff00 "]; b [pos="9,9", shape=point]; a -- b [color=purple, _draw_="c 7 -#a020f0 "]
  }`).geometry;
  expect([...nodeLines.subarray(0, 4)]).toEqual([0, 128, 0, 255]);
  expect([...nodeFills]).toEqual([0, 0, 0, 0, 0, 0, 0, 255]);
  expect([...edgeLines]).toEqual([128, 0, 128, 255]);
});
