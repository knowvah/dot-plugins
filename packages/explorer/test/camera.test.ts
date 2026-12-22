import { describe, expect, it } from 'vitest';
import { centreOn, fitView, panBy, shiftClearOf, type Size, toScene, toScreen, type View, visibleBounds, zoomAt, zoomRange } from '../src/logic/camera.js';
import { seeded } from './helpers/generate.js';

const SIZE: Size = { width: 1280, height: 800 };
const VIEW: View = { cx: 0.1, cy: -0.2, scale: 5_000 };

function randomPositions(count: number, height: number): Float32Array {
  const random = seeded(1);
  return Float32Array.from({ length: count * 2 }, (_, i) => (random() - 0.5) * (i % 2 === 0 ? 1 : height));
}

describe('conversion', () => {
  it('returns the same point after going there and back', () => {
    const random = seeded(2);
    for (let i = 0; i < 100; i++) {
      const point = { x: random() * SIZE.width, y: random() * SIZE.height };
      const back = toScreen(VIEW, SIZE, toScene(VIEW, SIZE, point));
      expect(back.x).toBeCloseTo(point.x, 6);
      expect(back.y).toBeCloseTo(point.y, 6);
    }
  });

  it('puts the centre of the view in the middle, with scene y up and screen y down', () => {
    expect(toScreen(VIEW, SIZE, { x: 0.1, y: -0.2 })).toEqual({ x: 640, y: 400 });
    expect(toScreen({ cx: 0, cy: 0, scale: 100 }, SIZE, { x: 1, y: 1 })).toEqual({ x: 740, y: 300 });
  });

  it('gives the bounds of the screen, with room around them', () => {
    const bounds = visibleBounds({ cx: 0, cy: 0, scale: 100 }, { width: 200, height: 100 }, 50);
    expect(bounds).toEqual({ minX: -1.5, minY: -1, maxX: 1.5, maxY: 1 });
  });
});

describe('fitting', () => {
  it.each([
    ['wide', 0.3],
    ['tall', 4],
  ])('keeps every node of a %s graph on screen, inside a margin', (_, height) => {
    const positions = randomPositions(500, height);
    const view = fitView(positions, SIZE);
    for (let i = 0; i < positions.length; i += 2) {
      const { x, y } = toScreen(view, SIZE, { x: positions[i]!, y: positions[i + 1]! });
      expect(x).toBeGreaterThan(5);
      expect(x).toBeLessThan(SIZE.width - 5);
      expect(y).toBeGreaterThan(5);
      expect(y).toBeLessThan(SIZE.height - 5);
    }
  });

  it.each([
    ['no nodes', []],
    ['one node', [0, 0]],
    ['nodes at one point', [0, 0, 0, 0, 0, 0]],
  ])('has a usable scale for %s', (_, positions) => {
    const view = fitView(new Float32Array(positions), SIZE);
    expect(view).toEqual({ cx: 0, cy: 0, scale: 720 });
  });

  it('has a usable scale while the container has no size', () => {
    const { scale } = fitView(new Float32Array([-0.5, 0, 0.5, 0]), { width: 0, height: 0 });
    expect(scale).toBeGreaterThan(0);
    expect(Number.isFinite(scale)).toBe(true);
  });
});

describe('moving', () => {
  it('moves the graph with the pointer', () => {
    const point = { x: 0.05, y: 0.05 };
    const before = toScreen(VIEW, SIZE, point);
    const after = toScreen(panBy(VIEW, 30, -12), SIZE, point);
    expect(after.x - before.x).toBeCloseTo(30, 6);
    expect(after.y - before.y).toBeCloseTo(-12, 6);
  });

  it.each([1.5, 0.4])('keeps the point under the cursor still when zooming by %d', (factor) => {
    const cursor = { x: 200, y: 700 };
    const under = toScene(VIEW, SIZE, cursor);
    const zoomed = zoomAt(VIEW, SIZE, { cursor, factor, range: { min: 1, max: 1e6 } });
    expect(zoomed.scale).toBeCloseTo(VIEW.scale * factor, 6);
    const now = toScreen(zoomed, SIZE, under);
    expect(now.x).toBeCloseTo(cursor.x, 6);
    expect(now.y).toBeCloseTo(cursor.y, 6);
  });

  it('stops at both ends of the range without moving', () => {
    const range = zoomRange({ cx: 0, cy: 0, scale: 720 });
    expect(range.min).toBe(360);
    expect(range.max).toBeGreaterThan(720 * 1_000);
    const cursor = { x: 3, y: 4 };
    const out = zoomAt(VIEW, SIZE, { cursor, factor: 1e-9, range });
    expect(out.scale).toBe(range.min);
    expect(zoomAt(out, SIZE, { cursor, factor: 0.5, range })).toEqual(out);
    expect(zoomAt(VIEW, SIZE, { cursor, factor: Infinity, range }).scale).toBe(range.max);
  });
});

it.each([
  ['under the panel', { left: 700, bottom: 300 }, { x: 900, y: 100 }, -240],
  ['just beside it', { left: 700, bottom: 300 }, { x: 680, y: 100 }, -20],
  ['clear to its left', { left: 700, bottom: 300 }, { x: 600, y: 100 }, 0],
  ['clear below it', { left: 700, bottom: 300 }, { x: 900, y: 350 }, 0],
  ['under a panel that fills the width', { left: 8, bottom: 300 }, { x: 200, y: 100 }, 0],
])('moves a point clear of a panel: %s', (_, corner, point, expected) => {
  expect(shiftClearOf(corner, point, 40)).toBe(expected);
});

describe('bringing a node to the middle', () => {
  const RANGE = { min: 1, max: 5_000 };
  it.each([
    ['zooms in until labels have room', 100, 400, 1_200],
    ['stays as close as it was', 5_000, 400, 5_000],
    ['does not go beyond the limit', 100, 1_000_000, 5_000],
  ])('%s', (_, scale, nodes, expected) => {
    expect(centreOn({ cx: 0, cy: 0, scale }, { x: 0.2, y: -0.1 }, nodes, RANGE)).toEqual({ cx: 0.2, cy: -0.1, scale: expected });
  });
});
