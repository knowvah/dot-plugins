import { describe, expect, it } from 'vitest';
import type { SceneData } from '../src/data/extract.js';
import { arrowsFor, MAX_ARROWS } from '../src/logic/arrows.js';
import { fitView, type Size, toScreen } from '../src/logic/camera.js';
import { NODE_RADIUS } from '../src/logic/sizes.js';
import { generateMesh, generateTree, seeded } from './helpers/generate.js';
import { growsLinearly } from './helpers/scaling.js';
import { sceneOf } from './helpers/scenes.js';

const SIZE: Size = { width: 1000, height: 800 };
const fitted = (scene: SceneData) => fitView(scene.positions, SIZE);
const directed = (source: string) => source.replace(/^(strict )?graph/, '$1digraph').replaceAll('--', '->');

describe('direction and place', () => {
  it('puts the tip at the edge of the head, pointing along the edge', () => {
    const scene = sceneOf('digraph { a [pos="0,0"]; b [pos="10,0"]; c [pos="10,8"]; a -> b; b -> c }');
    const [right, up] = arrowsFor(scene, fitted(scene), SIZE);
    // Positions are 32-bit, so places are close rather than exact.
    expect(right!.x).toBeCloseTo(950 - NODE_RADIUS, 3);
    expect(right!.y).toBeCloseTo(760, 3);
    expect([right!.dx, right!.dy]).toEqual([1, 0]);
    expect(up!.x).toBeCloseTo(950, 3);
    expect(up!.y).toBeCloseTo(40 + NODE_RADIUS, 3);
    expect([up!.dx, up!.dy]).toEqual([0, -1]);
  });

  it('points every arrow at its head on a larger graph', () => {
    const scene = sceneOf(directed(generateTree(60, 4)));
    const view = fitted(scene);
    const arrows = arrowsFor(scene, view, SIZE);
    expect(arrows.length).toBeGreaterThan(20);
    const heads = Array.from({ length: scene.edgeCount }, (_, i) => scene.edges[i * 2 + 1]!).map((node) =>
      toScreen(view, SIZE, { x: scene.positions[node * 2]!, y: scene.positions[node * 2 + 1]! }),
    );
    for (const { x, y, dx, dy } of arrows) {
      expect(Math.hypot(dx, dy)).toBeCloseTo(1, 6);
      const aim = { x: x + dx * NODE_RADIUS, y: y + dy * NODE_RADIUS };
      expect(heads.some((head) => Math.hypot(head.x - aim.x, head.y - aim.y) < 1e-6)).toBe(true);
    }
  });
});

describe('when there are none', () => {
  it('draws none for an undirected graph', () => {
    const scene = sceneOf('graph { a [pos="0,0"]; b [pos="10,0"]; a -- b }');
    expect(arrowsFor(scene, fitted(scene), SIZE)).toEqual([]);
  });

  it('draws none when too many heads are on screen, and some once zoomed in', () => {
    const scene = sceneOf(directed(generateMesh(MAX_ARROWS, 1)));
    const view = fitted(scene);
    expect(arrowsFor(scene, view, SIZE)).toEqual([]);
    const arrows = arrowsFor(scene, { ...view, scale: view.scale * 10 }, SIZE);
    expect(arrows.length).toBeGreaterThan(5);
    expect(arrows.length).toBeLessThan(MAX_ARROWS);
  });

  it('draws none for an edge too short to hold one', () => {
    const scene = sceneOf('digraph { a [pos="0,0"]; b [pos="1,0"]; c [pos="1000,0"]; a -> b }');
    expect(arrowsFor(scene, fitted(scene), SIZE)).toEqual([]);
  });

  it('draws none for a self-loop or two nodes at one point', () => {
    const scene = sceneOf('digraph { a [pos="0,0"]; b [pos="0,0"]; c [pos="9,0"]; a -> a; a -> b; b -> c }');
    const arrows = arrowsFor(scene, fitted(scene), SIZE);
    expect(arrows).toHaveLength(1);
    expect(Object.values(arrows[0]!).every(Number.isFinite)).toBe(true);
  });

  it('draws none for a head off screen, though its tail is on it', () => {
    const scene = sceneOf('digraph { a [pos="0,0"]; b [pos="10,0"]; a -> b }');
    const view = { cx: -0.5, cy: 0, scale: 5_000 };
    expect(arrowsFor(scene, view, SIZE)).toEqual([]);
    expect(arrowsFor(scene, { ...view, cx: 0.5 }, SIZE)).toHaveLength(1);
  });
});

/** A made-up scene, because parsing a graph this size would take longer than the check. */
function randomScene(edgeCount: number): SceneData {
  const random = seeded(1);
  return {
    ...sceneOf('graph {}'),
    nodeCount: edgeCount,
    edgeCount,
    directed: true,
    positions: Float32Array.from({ length: edgeCount * 2 }, () => random() - 0.5),
    edges: Uint32Array.from({ length: edgeCount * 2 }, () => Math.floor(random() * edgeCount)),
    labels: { text: '', offsets: new Uint32Array(edgeCount + 1) },
  };
}

it('takes time in proportion to the number of edges', () => {
  const prepare = (edgeCount: number) => {
    const scene = randomScene(edgeCount);
    // Nothing is on screen, so every edge is looked at.
    return () => {
      for (let i = 0; i < 10; i++) arrowsFor(scene, { cx: 50, cy: 50, scale: 1_000 }, SIZE);
    };
  };
  expect(growsLinearly(10_000, prepare)).toBe(true);
});
