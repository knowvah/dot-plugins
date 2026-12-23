import { expect, it } from 'vitest';
import type { SceneData } from '../src/data/extract.js';
import { buildEdgeIndex, buildNodeIndex, openIndex } from '../src/data/spatial.js';
import { seeded } from './helpers/generate.js';
import { growsLinearly } from './helpers/scaling.js';
import { sceneOf } from './helpers/scenes.js';

function randomPoints(count: number, seed: number): Float32Array {
  const random = seeded(seed);
  return Float32Array.from({ length: count * 2 }, () => random() - 0.5);
}

/** Nodes at these points, all of one size. */
function sceneAt(positions: Float32Array, size = 0): SceneData {
  const empty = sceneOf('graph {}');
  const sizes = new Float32Array(positions.length).fill(size);
  return { ...empty, nodeCount: positions.length / 2, positions, geometry: { ...empty.geometry, sizes } };
}

function scan(points: Float32Array, [minX, minY, maxX, maxY]: readonly [number, number, number, number]): number[] {
  const found: number[] = [];
  for (let i = 0; i * 2 < points.length; i++) {
    const x = points[i * 2]!;
    const y = points[i * 2 + 1]!;
    if (x >= minX && x <= maxX && y >= minY && y <= maxY) found.push(i);
  }
  return found;
}

it('finds the same points as a full scan', () => {
  const points = randomPoints(2_000, 3);
  const index = openIndex(buildNodeIndex(sceneAt(points)));
  const random = seeded(4);
  for (let i = 0; i < 100; i++) {
    const [x, y, width, height] = [random() - 0.5, random() - 0.5, random() / 2, random() / 2];
    const box = [x, y, x + width, y + height] as const;
    expect(index.search(...box).sort((a, b) => a - b)).toEqual(scan(points, box));
  }
});

it('finds a point on the edge of the box', () => {
  const point = new Float32Array([0.1, 0.2]);
  const index = openIndex(buildNodeIndex(sceneAt(point)));
  const x = Math.fround(0.1);
  expect(index.search(x, -1, x, 1)).toEqual([0]);
  // A node of size 0.1 reaches to 0.05 on each side.
  const wide = openIndex(buildNodeIndex(sceneAt(point, 0.1)));
  expect(wide.search(0.14, 0.24, 0.2, 0.3)).toEqual([0]);
  expect(wide.search(0.16, 0.2, 0.2, 0.3)).toEqual([]);
});

it('has no index, and finds nothing, without points', () => {
  expect(buildNodeIndex(sceneAt(new Float32Array()))).toBeNull();
  expect(openIndex(null).search(-1, -1, 1, 1)).toEqual([]);
});

it('finds the edges whose boxes touch an area, whichever way they point', () => {
  const scene = sceneOf('digraph { node [width=0, height=0]; a [pos="0,0"]; b [pos="10,10"]; c [pos="10,0"]; a -> b; b -> a; b -> c; c -> c }');
  const index = openIndex(buildEdgeIndex(scene));
  const near = (x: number, y: number) => index.search(x - 0.01, y - 0.01, x + 0.01, y + 0.01).sort();
  expect(near(0, 0)).toEqual([0, 1]);
  expect(near(0.5, 0.2)).toEqual([0, 1, 2]);
  expect(near(0.5, -0.5)).toEqual([0, 1, 2, 3]);
  expect(buildEdgeIndex(sceneOf('graph { a [pos="0,0"] }'))).toBeNull();
});

it('takes time in proportion to the number of points', () => {
  const prepare = (count: number) => {
    const points = randomPoints(count, 5);
    const scene = sceneAt(points);
    return () => buildNodeIndex(scene);
  };
  expect(growsLinearly(20_000, prepare)).toBe(true);
});
